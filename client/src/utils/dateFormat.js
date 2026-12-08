export const ALLOWED_TIME_SLOTS = [
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '12:30',
];

export function formatDateDDMMYYYY(dateInput) {
  if (!dateInput) return '';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateInput)) {
    return dateInput;
  }
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateInput));
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const parsed = new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) {
    return String(dateInput);
  }
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  return `${day}/${month}/${year}`;
}

export function derivePayableFee(consultationFee, visitType) {
  const numericFee = Number(consultationFee);
  if (!numericFee || Number.isNaN(numericFee)) return 0;
  return visitType === 'video' ? Math.round(numericFee * 0.8) : Math.round(numericFee);
}
