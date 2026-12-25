export const overLimitCategories = (items) =>
  (items || [])
    .filter(({ category, total }) => category && Number(category.monthly_limit) > 0 && Number(total) > Number(category.monthly_limit))
    .map(({ category, total }) => ({
      id: category.id,
      name: category.name,
      total: Number(total),
      limit: Number(category.monthly_limit),
      over: Number(total) - Number(category.monthly_limit),
    }))
    .sort((a, b) => b.over - a.over); // найбільше перевищення першим

export const alertKey = (month, item) => `${month}:${item.id}:${item.limit}`;

const STORAGE_KEY = 'budget-dismissed-limit-alerts';

export const readDismissed = () => {
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return []; 
  }
};

export const saveDismissed = (keys) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(keys.slice(-100))); 
  } catch {
  }
};
