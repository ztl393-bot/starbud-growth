// today / shift / monday 使用本地日历日期 YYYY-MM-DD。parseAmount 将元转为分，format 反向显示。
// create 建账，withRate 返回调整后的新账本，summary 按周一汇总，validate 返回原账本或抛出错误。
(function () {
  "use strict";

  const DAY = 86400000;
  const WEEK = 7 * DAY;
  const positive = amount => Number.isSafeInteger(amount) && amount > 0;
  const nonempty = text => typeof text === "string" && text.trim() !== "";

  function today(date = new Date()) {
    const two = n => String(n).padStart(2, "0");
    return `${String(date.getFullYear()).padStart(4, "0")}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  }

  // 只在取“今天”时使用设备时区，日历加减统一在 UTC 上计算，避开夏令时。
  function time(day) {
    if (typeof day !== "string" || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(day)) throw Error("日期格式有误");
    const ms = Date.parse(day + "T00:00:00Z");
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== day) {
      throw Error("日期不存在");
    }
    return ms;
  }

  function shift(day, n) {
    if (!Number.isInteger(n)) throw Error("天数必须是整数");
    const result = new Date(time(day) + n * DAY);
    if (!(result.getUTCFullYear() >= 1 && result.getUTCFullYear() <= 9999)) throw Error("日期超出范围");
    return result.toISOString().slice(0, 10);
  }

  function monday(day) {
    const date = new Date(time(day));
    date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
    return date.toISOString().slice(0, 10);
  }

  function parseAmount(input) {
    if (typeof input !== "string" && typeof input !== "number") return null;
    const parts = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(input).trim());
    if (!parts) return null;
    const cents = Number(parts[1] + (parts[2] || "").padEnd(2, "0"));
    return positive(cents) ? cents : null;
  }

  function format(cents) {
    if (!Number.isSafeInteger(cents)) throw Error("金额有误");
    const digits = String(Math.abs(cents)).padStart(3, "0");
    return (cents < 0 ? "-" : "") + digits.slice(0, -2) + "." + digits.slice(-2);
  }

  function create(day = today()) {
    return { start: day, rates: [{ week: monday(day), amount: 3000 }], expenses: [] };
  }

  function withRate(book, week, amount) {
    if (week !== monday(week) || week < monday(book.start)) throw Error("生效周有误");
    if (!positive(amount)) throw Error("每周零用钱必须大于 0");
    const rates = book.rates.filter(rate => rate.week !== week);
    rates.push({ week, amount });
    rates.sort((a, b) => a.week.localeCompare(b.week));
    return { ...book, rates };
  }

  function calculate(book, week, checkHistory) {
    if (monday(week) !== week) throw Error("请选择周一作为一周的开始");
    const changes = new Map(book.rates.map(rate => [rate.week, rate.amount]));
    const costs = new Map();
    for (const item of book.expenses) {
      const key = monday(item.day);
      costs.set(key, (costs.get(key) || 0) + item.amount);
    }

    // 只访问有消费或调额的周。中间跳过的整周按当时标准累加，不写入重复的发放流水。
    const weeks = new Set([...changes.keys(), ...costs.keys(), week]);
    let received = 0, spentAll = 0, allowance = 0, previous = null;
    for (const key of [...weeks].sort()) {
      if (key > week) break;
      if (previous) received += (time(key) - time(previous)) / WEEK * allowance;
      allowance = changes.get(key) ?? allowance;
      spentAll += costs.get(key) || 0;
      if (!Number.isSafeInteger(received + allowance)) throw Error("累计金额超出范围");
      if (checkHistory && spentAll > received + allowance) {
        throw Error(`${key} 这一周的余额不足，请检查金额`);
      }
      previous = key;
    }
    received += allowance;
    const spent = costs.get(week) || 0;
    const balance = received - spentAll;
    const total = balance + spent;
    return { opening: total - allowance, allowance, total, spent, balance, received, spentAll };
  }

  function summary(book, week) {
    return calculate(book, week, false);
  }

  function validate(book, asOf = today()) {
    if (!book || !Array.isArray(book.rates) || !book.rates.length || !Array.isArray(book.expenses)) {
      throw Error("账本格式有误");
    }
    const first = monday(book.start);
    const current = monday(asOf);
    if (book.start > asOf) throw Error("建账日期晚于今天，请检查设备日期");
    if (book.rates[0]?.week !== first) throw Error("缺少首周零用钱");
    let lastRateWeek = "";
    for (const rate of book.rates) {
      if (!rate || monday(rate.week) !== rate.week || rate.week <= lastRateWeek) throw Error("零用钱生效周有误");
      if (!positive(rate.amount)) throw Error("每周零用钱金额有误");
      lastRateWeek = rate.week;
    }
    const ids = new Set();
    for (const item of book.expenses) {
      if (!item || !nonempty(item.id) || ids.has(item.id)) throw Error("消费编号缺失或重复");
      ids.add(item.id);
      if (!nonempty(item.name)) throw Error("请填写买了什么");
      if (item.category != null && !nonempty(item.category)) throw Error("消费分类有误");
      if (!positive(item.amount)) throw Error("消费金额有误");
      if (typeof item.day !== "string" || item.day < first || item.day > asOf) {
        throw Error("消费日期应在建账首周周一到今天之间");
      }
      // 旧账目可没有创建时间；照片交由页面校验和压缩，账本不读取其内容。
      if (item.createdAt !== undefined && (typeof item.createdAt !== "string" ||
          !/^\d{4}-\d{2}-\d{2}T/.test(item.createdAt) || !Number.isFinite(Date.parse(item.createdAt)))) {
        throw Error("消费记录创建时间有误");
      }
    }
    calculate(book, lastRateWeek > current ? lastRateWeek : current, true);
    return book;
  }

  const api = { today, shift, monday, parseAmount, format, create, withRate, summary, validate };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.AllowanceLedger = api;
})();
