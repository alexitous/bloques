"""PPO para el agente de Bloques. Entornos en Node (rl/worker.mjs), red en PyTorch (CPU).

Uso: python rl/train.py --steps 20000000 --out rl/run1
"""
import argparse, base64, json, os, subprocess, time
from collections import deque

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

GRID, NCAT, NX, NA = 486, 8, 72, 23
NA1, NX1 = 18, 48   # primera parte (v1) de acciones y extras; lo nuevo va al final
NSTAGES = 13
GP = (GRID + 3) // 4 * 4
REC = GP + 4 * (NX + 3)
MASK0 = 1 + NCAT + 2 + 7 + 1 + 2 + 8  # posición de la máscara de acciones en los extras
TASK, WORKER = 'gather', 'worker.mjs'


def configure(task):
    """Tamaños de la tarea: 'gather' (del árbol al pico de hierro) o 'build' (construir la mansión)."""
    global GRID, NCAT, NX, NA, NSTAGES, GP, REC, TASK, WORKER
    TASK = task
    if task == 'build':
        GRID, NCAT, NX, NA, NSTAGES, WORKER = 968, 7, 35, 13, 10, 'buildworker.mjs'
    GP = (GRID + 3) // 4 * 4
    REC = GP + 4 * (NX + 3)


class Workers:
    def __init__(self, n_workers, n_envs, seed):
        here = os.path.dirname(os.path.abspath(__file__))
        self.n, self.W = n_envs, n_workers
        self.procs = [subprocess.Popen(['node', os.path.join(here, WORKER), str(n_envs), str(seed + 1000 * i)],
                                       stdin=subprocess.PIPE, stdout=subprocess.PIPE, bufsize=0) for i in range(n_workers)]

    def _read(self, p):
        need, chunks = self.n * REC, []
        while need:
            b = p.stdout.read(need)
            if not b:
                raise RuntimeError('worker murió')
            chunks.append(b); need -= len(b)
        return b''.join(chunks)

    def recv(self):
        raw = b''.join(self._read(p) for p in self.procs)
        a = np.frombuffer(raw, dtype=np.uint8).reshape(-1, REC)
        grid = a[:, :GRID].astype(np.int64)
        f = a[:, GP:].copy().view(np.float32)
        return grid, f[:, :NX], f[:, NX], f[:, NX + 1], f[:, NX + 2]

    def send(self, acts):
        acts = acts.astype(np.uint8)
        for i, p in enumerate(self.procs):
            p.stdin.write(acts[i * self.n:(i + 1) * self.n].tobytes())

    def close(self):
        for p in self.procs:
            p.stdin.close(); p.wait(timeout=10)


class Net(nn.Module):
    def __init__(self, h=256):
        super().__init__()
        self.emb = nn.EmbeddingBag(GRID * NCAT, h, mode='sum')
        nn.init.normal_(self.emb.weight, std=0.02)
        self.xin = nn.Linear(NX, h)
        self.h1 = nn.Linear(h, h)
        self.pi = nn.Linear(h, NA)
        self.v = nn.Linear(h, 1)
        nn.init.orthogonal_(self.pi.weight, 0.01); nn.init.zeros_(self.pi.bias)
        self.register_buffer('cell', torch.arange(GRID) * NCAT)

    def forward(self, grid, x):
        z = F.relu(self.emb(grid + self.cell) + self.xin(x))
        z = F.relu(self.h1(z))
        logits = self.pi(z)
        if TASK == 'build':
            mask = x[:, NX - NA:] > 0.5
        else:
            mask = torch.cat([x[:, MASK0:MASK0 + NA1], x[:, NX - (NA - NA1):]], 1) > 0.5
        logits = logits.masked_fill(~mask, -1e9)
        return logits, self.v(z).squeeze(-1)


def export(net, path):
    sd = {k: v.detach().cpu().numpy().astype(np.float32) for k, v in net.state_dict().items()}
    emb = sd['emb.weight']                       # (GRID*NCAT, h)
    scale = np.abs(emb).max(axis=1, keepdims=True) / 127 + 1e-12
    q = np.clip(np.round(emb / scale), -127, 127).astype(np.int8)
    b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
    out = {'grid': GRID, 'ncat': NCAT, 'nx': NX, 'na': NA, 'h': emb.shape[1],
           'emb_q': b64(q), 'emb_s': b64(scale[:, 0].astype(np.float32))}
    for k in ['xin', 'h1', 'pi']:
        out[k + '_w'] = b64(sd[k + '.weight']); out[k + '_b'] = b64(sd[k + '.bias'])
    with open(path, 'w') as f:
        json.dump(out, f)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--steps', type=float, default=2e7)
    ap.add_argument('--workers', type=int, default=3)
    ap.add_argument('--envs', type=int, default=32)
    ap.add_argument('--T', type=int, default=128)
    ap.add_argument('--lr', type=float, default=3e-4)
    ap.add_argument('--out', default='rl/run')
    ap.add_argument('--resume', default='')
    ap.add_argument('--threads', type=int, default=2)
    ap.add_argument('--task', default='gather', choices=['gather', 'build'])
    a = ap.parse_args()
    configure(a.task)
    torch.set_num_threads(a.threads)
    os.makedirs(a.out, exist_ok=True)
    gamma, lam, clip, epochs, nmb = 0.995, 0.95, 0.2, 3, 4
    net = Net()
    opt = torch.optim.Adam(net.parameters(), lr=a.lr, eps=1e-5)
    done_steps = 0
    if a.resume:
        ck = torch.load(a.resume)
        sd = ck['net']
        old_na = sd['pi.weight'].shape[0]
        if old_na < NA:
            # red antigua (v1, 18 acciones y 48 extras): los extras y acciones nuevos van al final
            assert old_na == NA1 and sd['xin.weight'].shape[1] == NX1, 'solo se amplía desde la v1'
            k = NA - old_na
            w = sd['xin.weight']
            sd['xin.weight'] = torch.cat([w, torch.zeros(w.shape[0], NX - NX1)], 1)
            sd['pi.weight'] = torch.cat([sd['pi.weight'], sd['pi.weight'].mean(0, keepdim=True).repeat(k, 1)], 0)
            sd['pi.bias'] = torch.cat([sd['pi.bias'], torch.full((k,), float(sd['pi.bias'].mean()))])
            net.load_state_dict(sd)
            print(f'ampliada de {old_na} a {NA} acciones', flush=True)
        else:
            net.load_state_dict(sd); opt.load_state_dict(ck['opt'])
        done_steps = ck['steps']
    W = Workers(a.workers, a.envs, seed=int(time.time()) % 100000)
    N, T = a.workers * a.envs, a.T
    g, x, _, _, _ = W.recv()
    bg = np.zeros((T, N, GRID), np.int64); bx = np.zeros((T, N, NX), np.float32)
    ba = np.zeros((T, N), np.int64); blp = np.zeros((T, N), np.float32); bv = np.zeros((T, N), np.float32)
    br = np.zeros((T, N), np.float32); bd = np.zeros((T, N), np.float32)
    stages = deque(maxlen=500); rets = deque(maxlen=500); ep_ret = np.zeros(N)
    log = open(os.path.join(a.out, 'log.jsonl'), 'a')
    t0 = time.time(); it = 0
    while done_steps < a.steps:
        frac = 1 - done_steps / a.steps
        for pg in opt.param_groups: pg['lr'] = a.lr * max(frac, 0.1)
        ent_coef = 0.003 + 0.012 * frac
        ts = time.time()
        for t in range(T):
            with torch.no_grad():
                logits, v = net(torch.from_numpy(g), torch.from_numpy(x))
                dist = torch.distributions.Categorical(logits=logits)
                act = dist.sample()
            W.send(act.numpy())
            bg[t], bx[t], ba[t] = g, x, act.numpy()
            blp[t], bv[t] = dist.log_prob(act).numpy(), v.numpy()
            g, x, r, d, s = W.recv()
            br[t], bd[t] = r, d
            ep_ret += r
            for i in np.nonzero(d)[0]:
                stages.append(int(s[i])); rets.append(ep_ret[i]); ep_ret[i] = 0
        t_roll = time.time() - ts
        with torch.no_grad():
            _, last_v = net(torch.from_numpy(g), torch.from_numpy(x))
        adv = np.zeros((T, N), np.float32); gae = 0; nv = last_v.numpy()
        for t in reversed(range(T)):
            nd = 1 - bd[t]
            delta = br[t] + gamma * nv * nd - bv[t]
            gae = delta + gamma * lam * nd * gae
            adv[t] = gae; nv = bv[t]
        ret = adv + bv
        G = torch.from_numpy(bg.reshape(-1, GRID)); X = torch.from_numpy(bx.reshape(-1, NX))
        A = torch.from_numpy(ba.reshape(-1)); LP = torch.from_numpy(blp.reshape(-1))
        ADV = torch.from_numpy(adv.reshape(-1)); RET = torch.from_numpy(ret.reshape(-1))
        B = T * N; mb = B // nmb
        stats = []
        for _ in range(epochs):
            perm = torch.randperm(B)
            for j in range(nmb):
                idx = perm[j * mb:(j + 1) * mb]
                logits, v = net(G[idx], X[idx])
                dist = torch.distributions.Categorical(logits=logits)
                lp = dist.log_prob(A[idx]); ratio = (lp - LP[idx]).exp()
                ad = ADV[idx]; ad = (ad - ad.mean()) / (ad.std() + 1e-8)
                pl = -torch.min(ratio * ad, ratio.clamp(1 - clip, 1 + clip) * ad).mean()
                vl = F.mse_loss(v, RET[idx])
                ent = dist.entropy().mean()
                loss = pl + 0.5 * vl - ent_coef * ent
                opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(net.parameters(), 0.5); opt.step()
                stats.append((pl.item(), vl.item(), ent.item()))
        done_steps += B; it += 1
        st = np.array(stages) if stages else np.zeros(1)
        rec = {'it': it, 'steps': done_steps, 'sps': round(B / (time.time() - ts)), 'roll_s': round(t_roll, 1),
               'ret': round(float(np.mean(rets)) if rets else 0, 2), 'eps': len(stages),
               'stage_mean': round(float(st.mean()), 2),
               'reach': [round(float((st >= k).mean()), 3) for k in range(1, NSTAGES + 1)],
               'pl': round(np.mean([s[0] for s in stats]), 4), 'vl': round(np.mean([s[1] for s in stats]), 4),
               'ent': round(np.mean([s[2] for s in stats]), 3), 'min': round((time.time() - t0) / 60, 1)}
        log.write(json.dumps(rec) + '\n'); log.flush()
        if it % 10 == 0:
            print(json.dumps(rec), flush=True)
        if it % 25 == 0 or done_steps >= a.steps:
            torch.save({'net': net.state_dict(), 'opt': opt.state_dict(), 'steps': done_steps}, os.path.join(a.out, 'ckpt.pt'))
            export(net, os.path.join(a.out, 'agent.json'))
    W.close()


if __name__ == '__main__':
    main()
