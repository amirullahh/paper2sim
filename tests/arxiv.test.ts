import { expect, test } from 'vitest';
import { parseArxivId } from '../src/shared/arxiv';

test.each([
  ['2003.00122', '2003.00122'],
  ['arXiv:2003.00122v6', '2003.00122v6'],
  ['https://arxiv.org/abs/2003.00122', '2003.00122'],
  ['http://www.arxiv.org/pdf/2003.00122v6.pdf', '2003.00122v6'],
  ['https://arxiv.org/abs/2003.00122?context=cs#x', '2003.00122'],
  ['arxiv.org/html/2003.00122v6', '2003.00122v6'],
  ['https://arxiv.org/abs/math/0211159v1', 'math/0211159v1'],
])('accepts %s', (input, id) => expect(parseArxivId(input)).toBe(id));

test.each([
  '', 'hello', 'file:///etc/passwd', 'http://127.0.0.1/pdf/2003.00122', 'https://arxiv.org.evil.com/abs/2003.00122',
  'https://evil.com/arxiv.org/abs/2003.00122', 'https://arxiv.org@evil.com/abs/2003.00122', 'https://arxiv.org:8080/abs/2003.00122',
  'https://arxiv.org/abs/../../2003.00122/x', 'https://arxiv.org/list/cs/new',
])('rejects %s', (input) => expect(parseArxivId(input)).toBeNull());
