/**
 * Utility functions for BudgetBro
 */

export function formatZAR(amount: number): string {
  return "R " + amount.toLocaleString('en-ZA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export function formatSAPhone(phone: string): string {
  // Simple SA phone formatter
  let cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('27')) {
    cleaned = '0' + cleaned.substring(2);
  }
  if (cleaned.length === 10) {
    return `+27 (${cleaned.substring(1, 3)}) ${cleaned.substring(3, 6)} ${cleaned.substring(6)}`;
  }
  return phone;
}

export function validateSAPhone(phone: string): boolean {
  // SA Phone formats: 0821234567, +27821234567, 27821234567
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('27') && cleaned.length === 11) return true;
  if (cleaned.startsWith('0') && cleaned.length === 10) return true;
  return false;
}

export function getAuthHeader() {
  const token = localStorage.getItem('budget_ai_token');
  return token ? { 'Authorization': `Bearer ${token}` } : {};
}

export function logout() {
  localStorage.removeItem('budget_ai_token');
}
