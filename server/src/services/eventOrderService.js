/**
 * Canonical Event Ordering & Gender Eligibility Engine
 * Standard Event Order:
 *  1. 100m
 *  2. 200m
 *  3. 400m
 *  4. 800m
 *  5. 1500m
 *  6. 3000m (Women only)
 *  7. 5000m
 *  8. 10000m (Men only)
 *  9. Hurdles (100m Hurdles for Women, 110m Hurdles for Men)
 * 10. Long Jump
 * 11. High Jump
 * 12. Triple Jump
 * 13. Discus Throw
 * 14. Shot Put
 * 15. Javelin
 * 16. Hammer Throw
 * Additional admin-created events follow in consistent alphabetical order,
 * followed by Relay events.
 */

function normalizeEventName(name) {
  if (!name || typeof name !== 'string') return '';
  return name
    .replace(/,/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function getStandardEventRank(event) {
  const norm = normalizeEventName(event?.name || event?.event_name || '');
  const type = event?.type || event?.event_type || 'individual';

  if (type === 'relay' || norm.includes('relay')) {
    if (/4\s*x\s*100/.test(norm)) return 1001;
    if (/4\s*x\s*400/.test(norm)) return 1002;
    return 1010;
  }

  if (/^100\s*m(\s*(sprint|run|dash))?$/.test(norm)) return 1;
  if (/^200\s*m(\s*(sprint|run|dash))?$/.test(norm)) return 2;
  if (/^400\s*m(\s*(sprint|run|dash))?$/.test(norm)) return 3;
  if (/^800\s*m(\s*(run|race))?$/.test(norm)) return 4;
  if (/^1500\s*m(\s*(run|race))?$/.test(norm)) return 5;
  if (/^3000\s*m(\s*(run|race))?$/.test(norm)) return 6;
  if (/^5000\s*m(\s*(run|race))?$/.test(norm)) return 7;
  if (/^10000\s*m(\s*(run|race))?$/.test(norm)) return 8;
  if (/^(100|110)\s*m\s*hurdles?$/.test(norm) || norm === 'hurdles') return 9;
  if (/^long\s*jump$/.test(norm)) return 10;
  if (/^high\s*jump$/.test(norm)) return 11;
  if (/^triple\s*jump$/.test(norm)) return 12;
  if (/^discus(\s*throw)?$/.test(norm)) return 13;
  if (/^shot\s*put$/.test(norm)) return 14;
  if (/^javelin(\s*throw)?$/.test(norm)) return 15;
  if (/^hammer(\s*throw)?$/.test(norm)) return 16;

  // Additional admin-created individual events (e.g. 400m Hurdles, Pole Vault)
  return 100;
}

/**
 * Returns 'F' if event is women-only, 'M' if men-only, or null if open to both.
 */
function getRestrictedGenderForEventName(name) {
  const norm = normalizeEventName(name);
  if (/^(3000|3\s*000)\s*m\b/.test(norm) && !norm.includes('steeple') && !norm.includes('walk')) {
    return 'F';
  }
  if (/\b100\s*m\s*hurdles?\b/.test(norm)) {
    return 'F';
  }
  if (/^(10000|10\s*000)\s*m\b/.test(norm) && !norm.includes('walk')) {
    return 'M';
  }
  if (/\b110\s*m\s*hurdles?\b/.test(norm)) {
    return 'M';
  }
  return null;
}

/**
 * Validates whether an event can belong to / be entered by a given M/F category.
 */
function validateEventEligibility(eventName, categoryOrGender) {
  const restricted = getRestrictedGenderForEventName(eventName);
  if (!restricted) return { valid: true };

  if (restricted === 'F' && categoryOrGender !== 'F') {
    const label = normalizeEventName(eventName).includes('hurdle') ? '100m Hurdles' : '3000m';
    return {
      valid: false,
      error: `Category eligibility rule: ${label} is for Women (F) only.`
    };
  }

  if (restricted === 'M' && categoryOrGender !== 'M') {
    const label = normalizeEventName(eventName).includes('hurdle') ? '110m Hurdles' : '10000m';
    return {
      valid: false,
      error: `Category eligibility rule: ${label} is for Men (M) only.`
    };
  }

  return { valid: true };
}

/**
 * Comparator for events array
 */
function compareEvents(a, b) {
  const rankA = getStandardEventRank(a);
  const rankB = getStandardEventRank(b);
  if (rankA !== rankB) return rankA - rankB;

  const nameA = (a.name || a.event_name || '').toLowerCase();
  const nameB = (b.name || b.event_name || '').toLowerCase();
  if (nameA !== nameB) return nameA.localeCompare(nameB);

  const catA = a.category || '';
  const catB = b.category || '';
  if (catA !== catB) return catA === 'M' ? -1 : 1;

  return (a.id || a.eventId || 0) - (b.id || b.eventId || 0);
}

function sortEvents(events = []) {
  return [...events].sort(compareEvents);
}

module.exports = {
  normalizeEventName,
  getStandardEventRank,
  getRestrictedGenderForEventName,
  validateEventEligibility,
  compareEvents,
  sortEvents
};
