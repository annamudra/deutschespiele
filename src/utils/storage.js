/**
 * Безпечні обгортки для localStorage (не падають у приватному режимі чи Node-тестах).
 */
export function safeGetItem(key) {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetItem(key, value) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, value);
  } catch {
    // Ігноруємо помилки квоти або обмежень приватного режиму
  }
}

export function safeRemoveItem(key) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(key);
  } catch {
    // Ігноруємо помилки доступу до сховища
  }
}
