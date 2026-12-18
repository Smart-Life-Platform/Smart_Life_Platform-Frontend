import { useEffect, useMemo, useRef, useState } from 'react';
import '../styles/budget.css';
import '../styles/budget-api.css';
import '../styles/budget-modals.css';
import { accountParams } from '../components/budget/accounts';
import { monthKey, monthLabel } from '../components/budget/budgetUtils';
import {
  updateBudgetCategory, getBudgetOverview,
  getBudgetRecords, createBudgetRecord, deleteBudgetRecord, getBudgetSummary,
  getShoppingLists, createShoppingList, deleteShoppingList,
  createShoppingItem, updateShoppingItem, setShoppingItemPurchased, deleteShoppingItem,
} from '../api/budgetApi';
import MonthSwitcher from '../components/budget/MonthSwitcher/MonthSwitcher';
import AccountSelect from '../components/budget/AccountSelect/AccountSelect';
import BudgetOverview from '../components/budget/BudgetOverview/BudgetOverview';
import CategoryExpenses from '../components/budget/CategoryExpenses/CategoryExpenses';
import ExpensesChart from '../components/budget/ExpensesChart/ExpensesChart';
import TransactionForm from '../components/budget/TransactionForm/TransactionForm';
import TransactionFilters, { DEFAULT_FILTERS } from '../components/budget/TransactionFilters/TransactionFilters';
import TransactionList from '../components/budget/TransactionList/TransactionList';
import BudgetLimits from '../components/budget/BudgetLimits/BudgetLimits';
import LimitsSettings from '../components/budget/LimitsSettings/LimitsSettings';
import ShoppingList from '../components/budget/ShoppingList/ShoppingList';

const TABS = [
  ['overview', 'Overview'],
  ['transactions', 'Transactions'],
  ['shopping', 'Shopping'],
  ['limits', 'Limits'],
];

export default function BudgetPage() {
  const [tab, setTab] = useState('overview');
  const [transactionModalOpen, setTransactionModalOpen] = useState(
    () => new URLSearchParams(window.location.search).get('newTransaction') === '1'
  );
  const [date, setDate] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [accountId, setAccountId] = useState('all'); // 'all' або id рахунку з API
  const [accounts, setAccounts] = useState([]);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);

  const [categories, setCategories] = useState([]);
  const [lists, setLists] = useState([]);
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState(null);

  const [baseLoading, setBaseLoading] = useState(true);
  const [monthLoading, setMonthLoading] = useState(true);
  const [recordsLoading, setRecordsLoading] = useState(true);
  const [shoppingLoading, setShoppingLoading] = useState(true);
  const shoppingLoadedKey = useRef(null);
  const recordsLoadedKey = useRef(null);
  const categoriesReady = useRef(false); // категорії вже отримані, тож підсумок можна запитувати окремо
  const [error, setError] = useState('');
  const [baseKey, setBaseKey] = useState(0); // збільшуємо, щоб перезавантажити категорії й покупки
  const [monthReload, setMonthReload] = useState(0); // збільшуємо, щоб перезавантажити записи й підсумок

  const month = monthKey(date);
  const allDates = filters.dates === 'all';

  useEffect(() => {
    let cancelled = false;
    const withCategories = !categoriesReady.current;
    if (withCategories) setBaseLoading(true);
    setMonthLoading(true);
    const request = withCategories
      ? getBudgetOverview(month, accountId)
      : getBudgetSummary(month, accountId).then((sum) => ({ summary: sum }));
    request
      .then(({ categories: cats, accounts: accs, summary: sum }) => {
        if (cancelled) return;
        if (cats) {
          setCategories(cats);
          setAccounts(accs || []);
          categoriesReady.current = true;
        }
        setSummary(sum);
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => {
        if (cancelled) return;
        setMonthLoading(false);
        setBaseLoading(false);
      });
    return () => { cancelled = true; };
  }, [month, monthReload, baseKey, accountId]);

  useEffect(() => {
    const key = `${allDates ? 'all' : month}:${accountId}:${monthReload}`;
    if (tab !== 'transactions' || recordsLoadedKey.current === key) return undefined;
    let cancelled = false;
    setRecordsLoading(true);
    setRecords([]);
    getBudgetRecords({ ...(allDates ? {} : { month }), ...accountParams(accountId) })
      .then((data) => {
        if (cancelled) return;
        setRecords(data);
        recordsLoadedKey.current = key;
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setRecordsLoading(false));
    return () => { cancelled = true; };
  }, [tab, month, monthReload, allDates, accountId]);

  useEffect(() => {
    if (tab !== 'shopping' || shoppingLoadedKey.current === baseKey) return undefined;
    let cancelled = false;
    setShoppingLoading(true);
    getShoppingLists()
      .then((data) => {
        if (cancelled) return;
        setLists(data);
        shoppingLoadedKey.current = baseKey;
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setShoppingLoading(false));
    return () => { cancelled = true; };
  }, [tab, baseKey]);

  const retry = () => {
    setError('');
    categoriesReady.current = false; // повторити й категорії, а не лише підсумок
    setBaseKey((k) => k + 1);
    setMonthReload((k) => k + 1);
  };

  // Виконує запит; помилку показує в банері й повертає undefined
  const run = async (action) => {
    try {
      setError('');
      return await action();
    } catch (e) {
      setError(e.message);
      return undefined;
    }
  };

  const income = summary?.income ?? 0;
  const expense = summary?.expense ?? 0;
  const byCategory = useMemo(() => {
    const byId = new Map(categories.map((category) => [category.id, category]));
    return (summary?.by_category || [])
      .map((x) => ({ category: byId.get(x.category_id), total: x.total, percent: x.percent }))
      .filter((x) => x.category);
  }, [summary, categories]);
  const loading = tab === 'shopping' ? shoppingLoading
    : baseLoading || (tab === 'transactions' ? recordsLoading : monthLoading);

  const visibleRecords = records.filter(
    (r) =>
      (filters.type === 'all' || r.type === filters.type) &&
      (filters.category_id === 'all' || r.category_id === Number(filters.category_id))
  );

  // ----- транзакції -----
  const closeTransactionModal = () => {
    setTransactionModalOpen(false);
    const url = new URL(window.location.href);
    if (url.searchParams.has('newTransaction')) {
      url.searchParams.delete('newTransaction');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
  };
  const addRecord = async (record) => {
    const created = await run(() => createBudgetRecord(record));
    if (created) {
      setMonthReload((k) => k + 1);
      closeTransactionModal();
    }
    return Boolean(created); // форма використовує це, щоб не очищати поля при помилці
  };
  const removeRecord = async (id) => {
    const done = await run(async () => { await deleteBudgetRecord(id); return true; });
    if (done) setMonthReload((k) => k + 1);
  };

  // ----- ліміти -----
  const saveLimit = async (id, value) => {
    const updated = await run(() => updateBudgetCategory(id, { monthly_limit: value }));
    if (updated) setCategories((cs) => cs.map((c) => (c.id === id ? updated : c)));
    return Boolean(updated); // вікно «Edit limit» лишається відкритим при помилці
  };

  // ----- списки покупок -----
  const patchList = (listId, fn) => setLists((ls) => ls.map((l) => (l.id === listId ? fn(l) : l)));

  const addList = async (title) => {
    const created = await run(() => createShoppingList(title));
    if (created) setLists((ls) => [{ ...created, items: created.items || [] }, ...ls]);
  };
  const removeList = async (listId) => {
    const done = await run(async () => { await deleteShoppingList(listId); return true; });
    if (done) setLists((ls) => ls.filter((l) => l.id !== listId));
  };
  // values: { name, quantity, unit }; Boolean потрібен вікну «Add/Edit item», щоб не закриватися при помилці
  const addItem = async (listId, values) => {
    const item = await run(() => createShoppingItem(listId, values));
    if (item) patchList(listId, (l) => ({ ...l, items: [...l.items, item] }));
    return Boolean(item);
  };
  const editItem = async (listId, itemId, values) => {
    const item = await run(() => updateShoppingItem(itemId, values));
    if (item) patchList(listId, (l) => ({ ...l, items: l.items.map((i) => (i.id === itemId ? item : i)) }));
    return Boolean(item);
  };
  const toggleItem = async (listId, itemId) => {
    const current = lists.find((l) => l.id === listId)?.items.find((i) => i.id === itemId);
    if (!current) return;
    const setPurchased = (value) =>
      patchList(listId, (l) => ({ ...l, items: l.items.map((i) => (i.id === itemId ? { ...i, is_purchased: value } : i)) }));
    setPurchased(!current.is_purchased); // одразу показуємо результат, при помилці повертаємо назад
    const saved = await run(() => setShoppingItemPurchased(itemId, !current.is_purchased));
    if (!saved) setPurchased(current.is_purchased);
  };
  const removeItem = async (listId, itemId) => {
    const done = await run(async () => { await deleteShoppingItem(itemId); return true; });
    if (done) patchList(listId, (l) => ({ ...l, items: l.items.filter((i) => i.id !== itemId) }));
  };

  return (
    <div className="budget-page">
      <header className="budget-head">
        <div className="budget-head__row">
          <h1>Budget and Shopping</h1>
          <div className="budget-toolbar">
            <MonthSwitcher date={date} onChange={setDate} />
            <AccountSelect accounts={accounts} value={accountId} onChange={setAccountId} />
          </div>
        </div>
        <nav className="budget-tabs" aria-label="Budget sections">
          {TABS.map(([key, label]) => (
            <button key={key} type="button" className={tab === key ? 'is-active' : ''} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
        </nav>
      </header>

      <div className="budget-body" aria-busy={loading}>
        {error && (
          <div className="b-alert" role="alert">
            <span>{error}</span>
            <button type="button" onClick={retry}>Retry</button>
            <button type="button" onClick={() => setError('')} aria-label="Dismiss">×</button>
          </div>
        )}

        {loading ? (
          <p className="b-loading">Loading…</p>
        ) : (
          <>
            {tab === 'overview' && (
              <>
                <BudgetOverview income={income} expense={expense} />
                <div className="budget-grid budget-grid--overview">
                  <section className="b-card">
                    <h3 className="b-card__title">Expenses by Category</h3>
                    <ExpensesChart items={byCategory} total={expense} caption={monthLabel(date)} />
                  </section>
                  <section className="b-card">
                    <div className="b-card__head">
                      <h3 className="b-card__title">Expense Categories</h3>
                      <small>Per month</small>
                    </div>
                    <CategoryExpenses items={byCategory} />
                  </section>
                </div>
              </>
            )}

            {tab === 'transactions' && (
              <div className="budget-grid budget-grid--transactions">
                <section className="b-card">
                  <h3 className="b-card__title">Add a transaction</h3>
                  <TransactionForm categories={categories} accounts={accounts} accountId={accountId} onAdd={addRecord} />
                </section>
                <section className="b-card">
                  <div className="b-card__head">
                    <h3 className="b-card__title">Transaction History</h3>
                    <small>{visibleRecords.length} Transactions</small>
                  </div>
                  <TransactionFilters filters={filters} onChange={setFilters} categories={categories} date={date} />
                  <TransactionList records={visibleRecords} categories={categories} onDelete={removeRecord} />
                </section>
              </div>
            )}

            {tab === 'shopping' && (
              <ShoppingList
                lists={lists}
                onToggle={toggleItem}
                onAddItem={addItem}
                onEditItem={editItem}
                onDeleteItem={removeItem}
                onAddList={addList}
                onDeleteList={removeList}
              />
            )}

            {tab === 'limits' && (
              <div className="budget-grid budget-grid--limits">
                <section className="b-card">
                  <BudgetLimits items={byCategory} categories={categories} />
                </section>
                <section className="b-card">
                  <LimitsSettings categories={categories} items={byCategory} onChange={saveLimit} />
                </section>
              </div>
            )}
          </>
        )}
      </div>

      {transactionModalOpen && !baseLoading && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && closeTransactionModal()}>
          <section className="task-modal overview-transaction-modal" role="dialog" aria-modal="true" aria-labelledby="overview-transaction-title">
            <header className="modal-heading">
              <div>
                <p className="eyebrow">BUDGET</p>
                <h2 id="overview-transaction-title">Add a transaction</h2>
              </div>
              <button type="button" className="close-button" aria-label="Close" onClick={closeTransactionModal}>×</button>
            </header>
            <TransactionForm categories={categories} accounts={accounts} accountId={accountId} onAdd={addRecord} />
          </section>
        </div>
      )}
    </div>
  );
}
