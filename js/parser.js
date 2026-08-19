/* ============================================================
 * parser.js — Smart parser for raw VIP assignment messages.
 * Turns text like:
 *   ONTARIO
 *   —> MGM-S (ON) - Extended + Direct <—
 *   New VIPs - Direct: $2000, $2286, $2400
 *   ReDeps - Direct: Each get 2-3 ReDeps of $1200 - $1800 ($1500 avg)
 * into structured book objects.
 * Exposed globally as window.VIPParser (and module.exports for tests).
 * ============================================================ */
(function (global) {
  'use strict';

  var WORD_NUMBERS = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
    eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
    fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
    nineteen: 19, twenty: 20
  };

  /** Strip emoji + decorative noise, normalize arrows/dashes/quotes. */
  function cleanLine(line) {
    return line
      // normalize fancy arrows & dashes
      .replace(/[\u2014\u2013]/g, '—')
      .replace(/\u2192/g, '->')
      .replace(/\u2190/g, '<-')
      // strip emoji & pictographs
      .replace(/[\u{1F300}-\u{1FAFF}\u{1F000}-\u{1F2FF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{2B00}-\u{2BFF}]/gu, '')
      // strip decorative bullets/asterisks/underscores used as markdown noise
      .replace(/^[\s*•·_~`>]+|[\s*_~`]+$/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  /** Is this line a book header? e.g. "—> DraftKings-CTM (ON) - Direct Only <—" */
  function matchBookHeader(line) {
    var m = line.match(/^(?:—+>|-{1,2}>|>+)\s*(.+?)\s*(?:<—+|<-{1,2}|<+)?\s*$/);
    if (!m) return null;
    var inner = m[1].trim();
    if (!inner) return null;
    return inner;
  }

  /** Extract a region tag like (ON) / (AB) from a name. */
  function extractRegionTag(name) {
    var m = name.match(/\((ON|AB|ONT|ALB|ONTARIO|ALBERTA)\)/i);
    if (!m) return null;
    var r = m[1].toUpperCase();
    return r.indexOf('ON') === 0 ? 'ON' : 'AB';
  }

  /** Detect budget type from a fragment of text. */
  function detectBudget(text) {
    var hasDirect = /\bdirect\b/i.test(text);
    var hasExt = /\bextended\b/i.test(text);
    if (hasDirect && hasExt) return 'Direct + Extended';
    if (hasDirect) return 'Direct';
    if (hasExt) return 'Extended';
    return '';
  }

  /** Parse all dollar amounts in a string -> array of numbers. */
  function parseAmounts(text) {
    var out = [];
    var re = /\$\s?([\d][\d,]*(?:\.\d+)?)\s*(k)?/gi;
    var m;
    while ((m = re.exec(text)) !== null) {
      var n = parseFloat(m[1].replace(/,/g, ''));
      if (m[2]) n *= 1000;
      if (!isNaN(n) && n > 0) out.push(n);
    }
    return out;
  }

  /** Parse a count like "Twelve (12)", "(5)", "five", "12". Returns int or null. */
  function parseCount(text) {
    var m = text.match(/\((\d{1,3})\)/);
    if (m) return parseInt(m[1], 10);
    m = text.match(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/i);
    if (m) return WORD_NUMBERS[m[1].toLowerCase()];
    m = text.match(/\b(\d{1,3})\s+(?:new\s+)?vips?\b/i);
    if (m) return parseInt(m[1], 10);
    return null;
  }

  /** Parse a "range of $X - $Y" and "average of $Z" from text. */
  function parseRange(text) {
    var range = null, avg = null;
    var m = text.match(/range\s+of\s+\$\s?([\d,]+)\s*(?:-|to|–|—)\s*\$?\s?([\d,]+)/i);
    if (!m) m = text.match(/\$\s?([\d,]+)\s*(?:-|to|–|—)\s*\$\s?([\d,]+)/i);
    if (m) {
      range = {
        min: parseFloat(m[1].replace(/,/g, '')),
        max: parseFloat(m[2].replace(/,/g, ''))
      };
    }
    m = text.match(/(?:average|avg)\s*(?:of)?\s*\$?\s?([\d,]+)/i) ||
        text.match(/\(\s*\$\s?([\d,]+)\s*(?:average|avg)\s*\)/i);
    if (m) avg = parseFloat(m[1].replace(/,/g, ''));
    return { range: range, avg: avg };
  }

  /** Parse ReDep count-per-VIP: "2-3 ReDeps", "up to 3 ReDeps", "get 5 ReDeps",
   *  "two ReDeps each", "at least 3 ReDeps". Returns {min,max} or null. */
  function parseRedepCount(text) {
    var m = text.match(/(\d{1,2})\s*(?:-|to|–)\s*(\d{1,2})\s*(?:re-?deps?)/i);
    if (m) return { min: parseInt(m[1], 10), max: parseInt(m[2], 10) };
    m = text.match(/up\s+to\s+(\d{1,2})\s*(?:re-?deps?)/i);
    if (m) return { min: 1, max: parseInt(m[1], 10) };
    m = text.match(/at\s+least\s+(\d{1,2})\s*(?:re-?deps?)/i);
    if (m) { var n0 = parseInt(m[1], 10); return { min: n0, max: n0 }; }
    m = text.match(/(\d{1,2})\s*(?:re-?deps?)\s*(?:each)?/i);
    if (m) { var n1 = parseInt(m[1], 10); return { min: n1, max: n1 }; }
    m = text.match(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b\s*(?:re-?deps?)/i);
    if (m) { var n2 = WORD_NUMBERS[m[1].toLowerCase()]; return { min: n2, max: n2 }; }
    return null;
  }

  /** Label after "New VIPs - Direct:" / "ReDeps - Extended:" */
  function parseSourceLabel(head) {
    var b = detectBudget(head);
    return b || '';
  }

  function midpoint(range, avg) {
    if (avg) return avg;
    if (range) return Math.round((range.min + range.max) / 2);
    return null;
  }

  /**
   * Main entry. Parses raw text into:
   * { region-agnostic books: [ {name, region, budget, paused, notes[],
   *     vipGroups:[{source, amounts[], count, range, avg}],
   *     redepRules:[{source, countPerVip:{min,max}, range, avg, note}] } ],
   *   warnings: [] }
   */
  function parse(rawText) {
    var lines = String(rawText || '').split(/\r?\n/);
    var books = [];
    var warnings = [];
    var currentRegion = null;
    var book = null;

    function pushBook(b) {
      if (b) books.push(b);
    }

    for (var i = 0; i < lines.length; i++) {
      var line = cleanLine(lines[i]);
      if (!line) continue;

      // --- Region header ---
      var regionMatch = line.match(/^\W*(ONTARIO|ALBERTA)\b\W*$/i);
      if (regionMatch) {
        currentRegion = regionMatch[1].toUpperCase() === 'ONTARIO' ? 'ON' : 'AB';
        continue;
      }

      // --- Book header ---
      var headerInner = matchBookHeader(line);
      if (headerInner) {
        pushBook(book);
        var paused = /\bpaused\b/i.test(headerInner);
        var inner = headerInner.replace(/\bpaused\b[:!.\s-]*/ig, '').trim();

        // Split "Name (ON) - Budget stuff" — budget part after last " - " that mentions budget words
        var name = inner, budgetText = '';
        var splitM = inner.match(/^(.*?)\s+[-–—]\s+((?:direct|extended|both).*)$/i);
        if (splitM) { name = splitM[1].trim(); budgetText = splitM[2]; }

        var regionTag = extractRegionTag(name);
        var region = regionTag || currentRegion || 'ON';
        // Normalize name: strip trailing punctuation
        name = name.replace(/\s*[-–—:]+\s*$/, '').trim();
        // Ensure display name carries a region tag
        var displayName = /\((ON|AB)\)/i.test(name) ? name : name + ' (' + region + ')';

        book = {
          name: displayName,
          region: region,
          budget: detectBudget(budgetText || inner),
          paused: paused,
          notes: [],
          vipGroups: [],
          redepRules: []
        };
        continue;
      }

      // Content lines outside any book -> ignore but warn once
      if (!book) {
        if (/\$|vip|redep/i.test(line)) warnings.push('Line skipped (no book header above it): "' + line + '"');
        continue;
      }

      // --- PAUSED status inside book body ---
      if (/^\W*paused\b/i.test(line) || /\bis\s+paused\b/i.test(line)) {
        book.paused = true;
        book.notes.push(line);
        continue;
      }

      // --- ReDep line ---
      if (/^re-?deps?\b/i.test(line)) {
        var rHeadSplit = line.split(':');
        var rHead = rHeadSplit[0];
        var rBody = rHeadSplit.slice(1).join(':').trim() || line;
        var rr = parseRange(rBody);
        var rule = {
          source: parseSourceLabel(rHead) || detectBudget(rBody),
          countPerVip: parseRedepCount(rBody),
          range: rr.range,
          avg: rr.avg,
          note: rBody
        };
        // "as many as you can" style
        if (!rule.countPerVip && /as many as/i.test(rBody)) {
          var atLeast = rBody.match(/at\s+least\s+(\d{1,2})/i);
          var n = atLeast ? parseInt(atLeast[1], 10) : 3;
          rule.countPerVip = { min: n, max: n };
        }
        book.redepRules.push(rule);
        continue;
      }

      // --- NEW VIP line ---
      if (/^new\b/i.test(line) || /^\W*new\s+vips?/i.test(line)) {
        var headSplit = line.split(':');
        var head = headSplit[0];
        var body = headSplit.slice(1).join(':').trim();
        if (!body) body = line.replace(/^new\b[\s:,-]*/i, '');
        var amounts = parseAmounts(body);
        var pr = parseRange(body);
        var count = parseCount(body);
        var group = {
          source: parseSourceLabel(head) || detectBudget(body),
          amounts: [],
          count: null,
          range: pr.range,
          avg: pr.avg,
          note: body
        };

        if (pr.range) {
          // Range-based group: count VIPs at avg/midpoint amount
          group.count = count || null;
          if (!group.count) {
            warnings.push('Could not detect VIP count for "' + book.name + '" — defaulted to 1. Line: "' + line + '"');
            group.count = 1;
          }
          var amt = midpoint(pr.range, pr.avg) || 2500;
          for (var k = 0; k < group.count; k++) group.amounts.push(amt);
        } else if (amounts.length) {
          group.amounts = amounts;
          group.count = amounts.length;
        } else if (count) {
          group.count = count;
          for (var k2 = 0; k2 < count; k2++) group.amounts.push(2500);
          warnings.push('No amounts/range found for "' + book.name + '" — used $2,500 placeholder for ' + count + ' VIPs.');
        } else {
          book.notes.push(line);
          continue;
        }
        book.vipGroups.push(group);
        // ReDep info embedded in a NEW line, e.g. "each get 5 ReDeps"
        var embedded = parseRedepCount(body);
        if (embedded && /re-?deps?/i.test(body)) {
          book.redepRules.push({
            source: group.source, countPerVip: embedded,
            range: null, avg: null, note: body
          });
        }
        continue;
      }

      // --- Anything else: keep as note ---
      book.notes.push(line);
    }
    pushBook(book);

    return { books: books, warnings: warnings };
  }

  /** Compute how many ReDep slots per VIP a book prescribes (uses max of rules). */
  function redepSlotsPerVip(book) {
    var total = 0, amount = null;
    (book.redepRules || []).forEach(function (r) {
      if (r.countPerVip) total += r.countPerVip.max;
      var a = midpoint(r.range, r.avg);
      if (a && !amount) amount = a;
    });
    return { slots: total, amount: amount || 0 };
  }

  var api = { parse: parse, parseAmounts: parseAmounts, parseCount: parseCount,
              parseRange: parseRange, parseRedepCount: parseRedepCount,
              redepSlotsPerVip: redepSlotsPerVip, cleanLine: cleanLine };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.VIPParser = api;
})(typeof window !== 'undefined' ? window : globalThis);
