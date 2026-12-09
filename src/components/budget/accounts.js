export const ALL_ACCOUNTS = { id: 'all', name: 'All Accounts' };

export const accountParams = (accountId) =>
  accountId && accountId !== 'all' ? { account_id: accountId } : {};
