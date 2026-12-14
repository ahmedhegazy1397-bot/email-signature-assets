export type TxType = 'expense' | 'income' | 'transfer_in' | 'transfer_out' | 'cash_withdrawal' | 'refund' | 'card_repayment' | 'adjustment_in' | 'adjustment_out';
export type Status = 'validated' | 'pending_review' | 'rejected';
export interface Account { id: string; name: string; type: string; currency: string; last4: string | null; accountLast4: string | null; balanceMinor: number }
export interface Tx {
  id: string; accountId: string; type: TxType; amountMinor: number; currency: string; merchant: string | null; category: string | null;
  receivedAt: string; occurredOn: string | null; status: Status; confidence: number | null; reasons: string[]; possibleDuplicate: boolean; source: string;
  /** Set when the transaction was made in another currency: amountMinor/currency are then the settled (account) values. */
  originalMinor?: number; originalCurrency?: string;
}
export interface UserCategory { id: string; name: string; icon: string; kind: 'spend' | 'income' }
export interface EditTx { type?: NewTx['type']; accountId?: string; amountMinor?: number; currency?: string; merchant?: string; category?: string; occurredOn?: string }
export interface Goal { id: string; name: string; emoji: string | null; currency: string; targetMinor: number; savedMinor: number; targetDate: string | null }
export interface Device { id: string; name: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null }
export interface Snapshot { accounts: Account[]; txs: Tx[]; goals: Goal[]; devices: Device[]; categories: UserCategory[]; loadedAt: string }
export interface NewTx { type: 'expense' | 'income' | 'refund' | 'cash_withdrawal'; accountId: string; amountMinor: number; merchant: string; category: string; occurredOn: string; clientId: string; currency?: string }
export interface NewAccount { name: string; type: string; currency: string; last4: string; accountLast4: string; openingMinor: number }
export interface AccountPatch { name?: string; type?: string; last4?: string; accountLast4?: string }
export interface NewGoal { name: string; emoji: string; currency: string; targetMinor: number; targetDate: string }
export interface DataSource {
  mode: 'demo' | 'live';
  email: string | null;
  load(): Promise<Snapshot>;
  addTx(t: NewTx): Promise<void>;
  addTransfer(from: string, to: string, amountMinor: number, clientId: string): Promise<void>;
  /** With `category` the owner's choice is saved on the transaction; `remember` also saves merchant -> category for next time. */
  approve(id: string, opts?: { category?: string; remember?: boolean }): Promise<void>;
  reject(id: string): Promise<void>;
  editTx(id: string, patch: EditTx): Promise<void>;
  deleteTx(id: string): Promise<void>;
  addCategory(name: string, icon: string, kind: 'spend' | 'income'): Promise<void>;
  deleteCategory(id: string): Promise<void>;
  addAccount(a: NewAccount): Promise<void>;
  updateAccount(id: string, p: AccountPatch): Promise<void>;
  /** Records the difference to reach `targetMinor` as a balance adjustment (not income/spending). */
  setBalance(id: string, targetMinor: number, note: string, clientId: string): Promise<void>;
  archiveAccount(id: string): Promise<void>;
  addGoal(g: NewGoal): Promise<void>;
  contribute(goalId: string, amountMinor: number): Promise<void>;
  deleteGoal(goalId: string): Promise<void>;
  createDevice(name: string, defaultAccountId: string | null): Promise<string>;
  revokeDevice(id: string): Promise<void>;
  signOut(): Promise<void>;
}
