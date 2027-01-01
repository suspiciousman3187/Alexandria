import { invoke } from '@tauri-apps/api/core';
import { useSyncExternalStore } from 'react';
import { appDataPath, inTauri } from './bridge';

export type Account = { id: string; name: string; chars: string[] };
export type AccountRelation = 'same' | 'different' | 'unknown';
type State = { accounts: Account[] };

const FILE = 'accounts.json';
export const ACCOUNT_NAME_MAX = 32;

let store: State = { accounts: [] };
let loading: Promise<void> | null = null;
let writes: Promise<void> = Promise.resolve();
const subs = new Set<() => void>();

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function readAccounts(v: unknown): Account[] {
  if (!Array.isArray(v)) return [];
  const taken = new Set<string>();
  const out: Account[] = [];
  for (const a of v) {
    if (!a || typeof a.id !== 'string' || typeof a.name !== 'string' || !Array.isArray(a.chars)) continue;
    const chars: string[] = [];
    for (const c of a.chars) {
      if (typeof c !== 'string' || taken.has(c.toLowerCase())) continue;
      taken.add(c.toLowerCase());
      chars.push(c);
    }
    out.push({ id: a.id, name: a.name, chars });
  }
  return out;
}

function load(): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    if (!inTauri) return;
    try {
      const p = JSON.parse(await invoke<string>('read_text_file', { path: await appDataPath(FILE) }));
      store = { accounts: readAccounts(p?.accounts) };
    } catch { return; }
    subs.forEach((s) => s());
  })();
  return loading;
}
void load();

async function update(change: (s: State) => State) {
  await load();
  const next = change(store);
  if (next === store) return;
  store = next;
  subs.forEach((s) => s());
  if (!inTauri) return;
  const contents = JSON.stringify(next);
  writes = writes.then(async () => {
    try { await invoke('write_text_file', { path: await appDataPath(FILE), contents }); } catch { return; }
  });
}

const subscribe = (cb: () => void) => { subs.add(cb); return () => { subs.delete(cb); }; };
const snapshot = () => store;

export function useAccounts(): State {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export function accountOf(accounts: Account[], char: string): Account | undefined {
  return accounts.find((a) => a.chars.some((c) => same(c, char)));
}

export function accountRelation(accounts: Account[], a: string, b: string): AccountRelation {
  const x = accountOf(accounts, a);
  const y = accountOf(accounts, b);
  if (!x || !y) return 'unknown';
  return x.id === y.id ? 'same' : 'different';
}

function place(accounts: Account[], char: string, id: string | null): Account[] {
  return accounts.map((a) => {
    const chars = a.chars.filter((c) => !same(c, char));
    if (a.id === id) return { ...a, chars: [...chars, char] };
    return chars.length === a.chars.length ? a : { ...a, chars };
  });
}

function freshName(accounts: Account[]): string {
  let n = accounts.length + 1;
  while (accounts.some((a) => same(a.name, `Account ${n}`))) n++;
  return `Account ${n}`;
}

export function assignChar(char: string, id: string | null) {
  void update((s) => ({ accounts: place(s.accounts, char, id) }));
}

export function createAccount(chars: string[] = []): string {
  const id = crypto.randomUUID();
  void update((s) => {
    let accounts = [...s.accounts, { id, name: freshName(s.accounts), chars: [] as string[] }];
    for (const c of chars) accounts = place(accounts, c, id);
    return { accounts };
  });
  return id;
}

export function renameAccount(id: string, name: string) {
  const clean = name.trim().slice(0, ACCOUNT_NAME_MAX);
  if (!clean) return;
  void update((s) => ({ accounts: s.accounts.map((a) => (a.id === id ? { ...a, name: clean } : a)) }));
}

export function deleteAccount(id: string) {
  void update((s) => ({ accounts: s.accounts.filter((a) => a.id !== id) }));
}
