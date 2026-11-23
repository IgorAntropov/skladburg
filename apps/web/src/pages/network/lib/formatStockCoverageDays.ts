export const formatStockCoverageDays = (locale: string, hundredths: bigint): string => {
  const absolute = hundredths < 0n ? -hundredths : hundredths;
  const fraction = (absolute % 100n).toString().padStart(2, '0');
  const decimal = `${hundredths < 0n ? '-' : ''}${String(absolute / 100n)}.${fraction}` as Intl.StringNumericLiteral;
  return new Intl.NumberFormat(locale, { style: 'unit', unit: 'day', unitDisplay: 'long' }).format(decimal);
};
