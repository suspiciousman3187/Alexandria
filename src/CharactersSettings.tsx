import { useMemo, useState, type ReactNode } from 'react';
import { useKnownCharacters, removeChar, type KnownChar } from './bridge';
import { useAnon } from './anonymize';
import { Button, Group, Row, Select } from './ui';
import { ACCOUNT_NAME_MAX, accountOf, assignChar, createAccount, deleteAccount, renameAccount, useAccounts, type Account } from './accounts';

const NONE = '';
const NEW = '+new';

function AccountName({ account, autoFocus, onDone }: { account: Account; autoFocus: boolean; onDone: () => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft != null) renameAccount(account.id, draft);
    setDraft(null);
    onDone();
  };
  return (
    <input
      value={draft ?? account.name}
      autoFocus={autoFocus}
      maxLength={ACCOUNT_NAME_MAX}
      aria-label="Account name"
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') { e.stopPropagation(); setDraft(null); }
      }}
      className="w-48 bg-field border border-line rounded-md px-2 py-1 text-[12px] font-semibold text-fg outline-none hover:border-line-2 focus:border-accent/50 transition-colors"
    />
  );
}

export function CharactersSettings() {
  const known = useKnownCharacters();
  const { accounts } = useAccounts();
  const anon = useAnon();
  const [confirm, setConfirm] = useState<string | null>(null);
  const [confirmAccount, setConfirmAccount] = useState<string | null>(null);
  const [naming, setNaming] = useState<string | null>(null);

  const chars = useMemo(
    () => [...known].sort((a, b) => (a.online === b.online ? a.name.localeCompare(b.name) : a.online ? -1 : 1)),
    [known],
  );
  const byAccount = useMemo(() => {
    const m = new Map<string, KnownChar[]>();
    for (const c of chars) {
      const id = accountOf(accounts, c.name)?.id ?? NONE;
      m.set(id, [...(m.get(id) ?? []), c]);
    }
    return m;
  }, [chars, accounts]);

  if (chars.length === 0 && accounts.length === 0) return null;

  const options = [NONE, ...accounts.map((a) => a.id), NEW];
  const optionLabel = (v: string): ReactNode => (
    <span className="block truncate">{v === NONE ? 'Ungrouped' : v === NEW ? 'New account…' : accounts.find((a) => a.id === v)?.name}</span>
  );
  const pick = (name: string, v: string) => {
    if (v === NEW) setNaming(createAccount([name]));
    else assignChar(name, v === NONE ? null : v);
  };

  const row = (c: KnownChar) => (
    <Row
      key={c.name}
      label={<span className="flex items-center gap-2"><span className={`w-1.5 h-1.5 rounded-full shrink-0 ${c.online ? 'bg-emerald-400' : 'bg-fg-4'}`} />{anon(c.name)}</span>}
      desc={[c.main, c.sub].filter(Boolean).join('/') || undefined}
    >
      {confirm === c.name && !c.online ? (
        <span className="flex items-center gap-1.5">
          <Button size="sm" onClick={() => setConfirm(null)}>Cancel</Button>
          <Button size="sm" variant="danger" onClick={() => { assignChar(c.name, null); void removeChar(c.name); setConfirm(null); }}>Remove</Button>
        </span>
      ) : (
        <span className="flex items-center gap-2">
          {c.online && <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-400/80">Connected</span>}
          <span className="block w-40">
            <Select value={accountOf(accounts, c.name)?.id ?? NONE} onChange={(v) => pick(c.name, v)} options={options} renderOption={optionLabel} full />
          </span>
          {c.online ? <span className="w-7" /> : (
            <button onClick={() => setConfirm(c.name)} aria-label={`Remove ${anon(c.name)}`} className="le-tap grid place-items-center w-7 h-7 rounded-md text-fg-4 hover:text-red-300 hover:bg-red-500/10 transition-colors">
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6" /><path d="M10 11v6M14 11v6" /></svg>
            </button>
          )}
        </span>
      )}
    </Row>
  );

  const ungrouped = byAccount.get(NONE) ?? [];

  return (
    <>
      <div className="flex items-center gap-3 px-1 mb-4">
        <p className="min-w-0 flex-1 text-[11px] text-fg-4 leading-snug">Group characters that share a POL account. Mail then knows who can receive POLSendable items.</p>
        <Button size="sm" className="shrink-0" onClick={() => setNaming(createAccount())}>New Account</Button>
      </div>

      {accounts.map((a) => {
        const members = byAccount.get(a.id) ?? [];
        return (
          <section key={a.id} className="mb-5">
            <div className="flex items-center gap-2 px-1 mb-2">
              <span className="w-[3px] h-3.5 rounded-sm bg-accent" />
              <AccountName account={a} autoFocus={naming === a.id} onDone={() => setNaming(null)} />
              <span className="text-[10px] text-fg-4 tabular-nums">{members.length}</span>
              <span className="ml-auto flex items-center gap-1.5">
                {confirmAccount === a.id ? (
                  <>
                    <Button size="sm" onClick={() => setConfirmAccount(null)}>Cancel</Button>
                    <Button size="sm" variant="danger" onClick={() => { deleteAccount(a.id); setConfirmAccount(null); }}>Ungroup All</Button>
                  </>
                ) : (
                  <Button size="sm" onClick={() => (members.length ? setConfirmAccount(a.id) : deleteAccount(a.id))}>Delete Account</Button>
                )}
              </span>
            </div>
            <div className="rounded-xl bg-surface border border-line divide-y divide-line overflow-hidden">
              {members.length ? members.map(row) : <div className="px-3.5 py-2.5 text-[12px] text-fg-4">No characters yet. Pick this account from a character's dropdown.</div>}
            </div>
          </section>
        );
      })}

      {ungrouped.length > 0 && (
        <Group title={accounts.length ? 'Ungrouped' : 'Characters'} right={<span className="text-[10px] text-fg-4 tabular-nums">{ungrouped.length}</span>}>
          {ungrouped.map(row)}
        </Group>
      )}
    </>
  );
}
