const test = require("node:test");
const assert = require("node:assert/strict");
const { today, shift, monday, parseAmount, format, create, summary, withRate, validate } =
  require("../allowance-ledger.js");

const first = "2026-12-28", second = "2027-01-04", third = "2027-01-11";
const purchase = (id, day, amount) => ({
  id, day, amount, name: "铅笔", photo: null, createdAt: day + "T00:00:00.000Z"
});

test("本地日历、跨年、周日与闰年", () => {
  assert.equal(today(new Date(2027, 0, 1, 0, 15)), "2027-01-01");
  assert.equal(today(new Date(2026, 11, 31, 23, 55)), "2026-12-31");
  assert.equal(shift("2024-03-01", -1), "2024-02-29");
  assert.equal(shift(first, 7), second);
  assert.equal(monday("2027-01-03"), first);
  assert.equal(monday(second), second);
  assert.throws(() => monday("2026-02-29"));
  assert.throws(() => shift("2026-1-1", 1));
  assert.throws(() => summary(create(first), "2027-01-03"));
});

test("按整数分解析和显示，拒绝多余小数、非正数和越界金额", () => {
  for (const [input, cents] of [[" 30 ", 3000], ["0.01", 1], ["001.5", 150], [1.15, 115], ["8.03", 803]]) {
    assert.equal(parseAmount(input), cents);
  }
  for (const input of [null, [], {}, "", " ", "0.00", 0, "-1", "+2", "1.", ".5", "1.234", "2e1",
    "1,100", "1元", Infinity, NaN, "90071992547409.92"]) assert.equal(parseAmount(input), null);
  assert.equal(format(0), "0.00");
  assert.equal(format(1), "0.01");
  assert.equal(format(115), "1.15");
  assert.equal(format(3000), "30.00");
  assert.equal(format(Number.MAX_SAFE_INTEGER), "90071992547409.91");
});

test("首周允许从周一补记，跨周结余并自动发放，反复查看不重复入账", () => {
  const book = create("2027-01-03");
  assert.deepEqual(book.rates, [{ week: first, amount: 3000 }]);
  book.expenses.push(purchase("1", first, 115), purchase("2", "2027-01-03", 1000), purchase("3", second, 1));
  assert.equal(validate(book, second), book);
  const before = structuredClone(book);
  assert.equal(summary(book, "2026-12-21").balance, 0);
  assert.deepEqual(summary(book, first), {
    opening: 0, allowance: 3000, total: 3000, spent: 1115, balance: 1885, received: 3000, spentAll: 1115
  });
  const expected = { opening: 1885, allowance: 3000, total: 4885, spent: 1, balance: 4884, received: 6000, spentAll: 1116 };
  assert.deepEqual(summary(book, second), expected);
  assert.deepEqual(summary(book, second), expected);
  assert.equal(summary(book, shift(first, 7 * 52)).balance, 53 * 3000 - 1116);
  assert.deepEqual(book, before);
});

test("可选分类和照片不影响金额，保留创建时间", () => {
  const book = create(first);
  const photo = "data:image/jpeg;base64,/9j/2Q==";
  book.expenses.push({ ...purchase("1", first, 500), photo }, { ...purchase("2", first, 150), category: "文具" });
  const copy = structuredClone(book);
  assert.deepEqual(validate(book, second), copy);
  assert.equal(summary(book, second).balance, 5350);
  assert.deepEqual(book, copy);
});

test("本周调额不改变历史和明确预设的下周标准", () => {
  const base = create(first);
  const scheduled = withRate(base, third, 3000);
  assert.equal(validate(scheduled, second), scheduled);
  const changed = withRate(withRate(scheduled, second, 4000), second, 4500);
  assert.deepEqual(changed.rates.map(r => r.amount), [3000, 4500, 3000]);
  assert.equal(base.rates.length, 1);
  assert.equal(summary(scheduled, second).allowance, 3000);
  assert.equal(summary(changed, first).balance, 3000);
  assert.equal(summary(changed, second).balance, 7500);
  assert.equal(summary(changed, third).balance, 10500);
  assert.equal(summary(changed, shift(third, 35)).balance, 25500);
  assert.throws(() => withRate(base, shift(first, -7), 100));
  assert.throws(() => withRate(base, shift(first, 1), 100));
  assert.throws(() => withRate(base, first, 0));
});

test("可刚好用完，补记或调低金额造成历史任意周透支时拒绝", () => {
  const book = create(first);
  book.expenses.push(purchase("1", second, 6000));
  assert.equal(validate(book, third), book);
  assert.equal(summary(book, second).balance, 0);
  assert.throws(() => validate(withRate(book, first, 2999), third), /2027-01-04.*余额不足/);
  book.expenses.push(purchase("2", first, 1));
  assert.throws(() => validate(book, third), /2027-01-04.*余额不足/);
  book.expenses.push(purchase("3", first, 3000));
  assert.throws(() => validate(book, third), /2026-12-28.*余额不足/);
});

test("拒绝异常账本、错序、无效日期、缺失或重复的消费和异常金额", () => {
  const book = create(first);
  const item = purchase("1", first, 200);
  for (const invalid of [null, {}, { ...book, start: third }, { ...book, rates: [] },
    { ...book, rates: [...book.rates, ...book.rates] },
    { ...book, rates: [...book.rates, { week: third, amount: 100 }, { week: second, amount: 200 }] },
    { ...book, rates: [{ week: first, amount: Number.MAX_SAFE_INTEGER }] },
    { ...book, expenses: [item, item] }, { ...book, expenses: [null] }]) {
    assert.throws(() => validate(invalid, second));
  }
  for (const patch of [{ id: "" }, { name: " " }, { createdAt: "abc" }, { amount: -10 }, { amount: 0 },
    { amount: 10.2 }, { amount: "100" }, { day: "2026-12-32" }, { day: shift(first, -1) }, { day: third }]) {
    assert.throws(() => validate({ ...book, expenses: [{ ...item, ...patch }] }, second));
  }
});
