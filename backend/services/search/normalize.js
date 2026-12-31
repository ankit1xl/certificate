// featureos:global-header@1.0.0
/**
 * Lower case, accents removed, single spaces. Only the general combining marks are dropped:
 * vowel signs in Hindi and other Indian scripts are marks too, and removing them would change the word.
 */
export const normalize = (value) => String(value ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
