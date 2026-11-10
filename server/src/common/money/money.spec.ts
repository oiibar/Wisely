import { csvField, csvLine } from '../csv/csv';
import { centsToDecimal, nextMonthStart, toInt } from './money';

describe('money helpers', () => {
  it.each([
    [0, '0.00'],
    [5, '0.05'],
    [123456, '1234.56'],
    [-4599, '-45.99'],
  ])('centsToDecimal(%i) = %s', (cents, text) => {
    expect(centsToDecimal(cents)).toBe(text);
  });

  it('rolls months over the year end and parses Postgres aggregates', () => {
    expect(nextMonthStart('2026-12')).toBe('2027-01-01');
    expect(nextMonthStart('2026-02')).toBe('2026-03-01');
    expect(toInt('42')).toBe(42);
    expect(toInt(null)).toBe(0);
  });
});

describe('csv helpers', () => {
  it('quotes per RFC 4180', () => {
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField(null)).toBe('');
    expect(csvLine(['x', 1, undefined])).toBe('x,1,');
  });

  it('neutralises formulas but keeps negative numbers numeric', () => {
    expect(csvField('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvField('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvField('-2+3')).toBe("'-2+3");
    expect(csvField('-45.99')).toBe('-45.99');
  });
});
