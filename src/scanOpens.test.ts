import test from 'node:test';
import assert from 'node:assert/strict';
import { scanOpens } from './scanOpens.ts';

function counter() {
  let n = 0;
  return { opens: scanOpens(() => n++), total: () => n };
}

test("the app's own Scan button counts once, when the scanner closes", () => {
  const { opens, total } = counter();
  assert.equal(total(), 0);
  opens.left();
  assert.equal(total(), 1);
});

test('a scan this page asked for counts once, right away', () => {
  const { opens, total } = counter();
  opens.asked();
  assert.equal(total(), 1);
  opens.left();
  assert.equal(total(), 1);
});

test('several scans in a row, opened both ways, each count once', () => {
  const { opens, total } = counter();
  opens.asked();
  opens.left();
  opens.left();
  opens.left();
  opens.asked();
  opens.left();
  opens.left();
  assert.equal(total(), 5);
});

test("a scan the app refused doesn't hide the next open", () => {
  const { opens, total } = counter();
  opens.asked();
  opens.refused();
  opens.left();
  assert.equal(total(), 2);
});

test('the Pro offer from the Scan button counts nothing', () => {
  const { opens, total } = counter();
  opens.refused();
  assert.equal(total(), 0);
});
