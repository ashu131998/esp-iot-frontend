import { describe, expect, it } from 'vitest';

import { alwaysShown, appHome, factoryOrigin, forwardTarget, readCookie, shortLink, signedInHome, signInTarget } from './redirect';

const origins = {
  APP_ORIGIN: 'https://app.floorbeat.in',
  STAFF_ORIGIN: 'https://ops.floorbeat.in',
};
const prod = { ...origins, FACTORY_HOST_SUFFIX: '.floorbeat.in' };
const stage = { APP_ORIGIN: 'https://stage-app.floorbeat.in', STAFF_ORIGIN: 'https://stage-ops.floorbeat.in', FACTORY_HOST_SUFFIX: '.stage.floorbeat.in' };

describe('the app everyone signs in at (the owner, 2026-12-04)', () => {
  it('is dashboard.<suffix> in production, on stage and dev; the app without factory addresses (a laptop)', () => {
    expect(appHome(prod)).toBe('https://dashboard.floorbeat.in/');
    expect(appHome(stage)).toBe('https://dashboard.stage.floorbeat.in/');
    expect(appHome({ ...origins, FACTORY_HOST_SUFFIX: 'dev.floorbeat.in' })).toBe('https://dashboard.dev.floorbeat.in/');
    expect(appHome(origins)).toBe('https://app.floorbeat.in/');
    expect(appHome({ ...origins, FACTORY_HOST_SUFFIX: '  ' })).toBe('https://app.floorbeat.in/');
  });

  it('"Log in" opens the app\'s sign-in: no factory ID asked, the person\'s apps after it ("it is still asking factory id")', () => {
    for (const p of ['/login', '/login/', '/login.html']) expect(signInTarget(p, prod), p).toBe('https://dashboard.floorbeat.in/');
    expect(signInTarget('/login', stage)).toBe('https://dashboard.stage.floorbeat.in/');
  });

  it('"Staff sign in" still opens the staff console\'s own sign-in (ops is not changed)', () => {
    for (const p of ['/login/staff', '/login/staff/', '/login/staff.html']) expect(signInTarget(p, prod), p).toBe('https://ops.floorbeat.in/internal/login');
    expect(signInTarget('/login/staff', stage)).toBe('https://stage-ops.floorbeat.in/internal/login');
  });

  it('every other address is left to the rest (a factory\'s sign-in without its subdomain: forwardTarget)', () => {
    for (const p of ['/', '/roi', '/loginx', '/login/other', '/f/factory-01/login', '/f/factory-01', '/internal/login']) {
      expect(signInTarget(p, prod), p).toBeNull();
    }
  });
});

describe('signedInHome', () => {
  it('returns null for visitors without the hint cookie', () => {
    expect(signedInHome(null, origins)).toBeNull();
    expect(signedInHome('other=1', origins)).toBeNull();
  });

  it('sends a factory\'s people to the app, to the list of their apps (not straight to a dashboard)', () => {
    expect(signedInHome('a=1; fb_home=%2Ffactories%2Ffactory-a', prod)).toBe('https://dashboard.floorbeat.in/');
    expect(signedInHome('fb_home=/factories/f_2', prod)).toBe('https://dashboard.floorbeat.in/');
    expect(signedInHome('fb_home=/factories/factory-a', origins)).toBe('https://app.floorbeat.in/');   // a laptop
  });

  it('sends our staff to the app too, to the factories and then a factory\'s apps ("for all type of accounts")', () => {
    expect(signedInHome('fb_home=/internal', prod)).toBe('https://dashboard.floorbeat.in/');
    expect(signedInHome('fb_home=/internal', stage)).toBe('https://dashboard.stage.floorbeat.in/');
  });

  it('ignores values that could redirect elsewhere', () => {
    for (const bad of [
      '//evil.com',
      'https://evil.com',
      '/factories/../admin',
      '/factories/a/b',
      '/internal/users',
      '%E0%A4%A',
    ]) {
      expect(signedInHome(`fb_home=${bad}`, origins)).toBeNull();
    }
  });
});

describe('readCookie', () => {
  it('matches the exact cookie name', () => {
    expect(readCookie('xfb_home=/internal; fb_home=/factories/a', 'fb_home')).toBe(
      '/factories/a',
    );
  });
});

describe('alwaysShown', () => {
  it('keeps the ROI calculator and partners page open to signed-in visitors', () => {
    for (const p of ['/roi', '/roi.html', '/roi/', '/partners', '/partners.html', '/privacy', '/terms', '/terms.html', '/security', '/app', '/app.html']) expect(alwaysShown(p)).toBe(true);
  });
  it('sends signed-in visitors on from every other page', () => {
    for (const p of ['/', '/index.html', '/login', '/roi-calc.js', '/partnersx']) expect(alwaysShown(p)).toBe(false);
  });
});

describe('forwardTarget (addresses that lost their subdomain)', () => {
  const o = { APP_ORIGIN: 'https://app.floorbeat.in', STAFF_ORIGIN: 'https://ops.floorbeat.in' };

  it('sends factory sign-in and dashboard pages to the app, query and all', () => {
    expect(forwardTarget('/f/factory-01/login', '', o)).toBe('https://app.floorbeat.in/f/factory-01/login');
    expect(forwardTarget('/f/factory-01', '?next=%2Ff%2Ffactory-01', o)).toBe('https://app.floorbeat.in/f/factory-01?next=%2Ff%2Ffactory-01');
    expect(forwardTarget('/f/Factory-01/forgot-password', '', o)).toBe('https://app.floorbeat.in/f/Factory-01/forgot-password');
    expect(forwardTarget('/factories/factory-01/results', '?month=2026-10', o)).toBe('https://app.floorbeat.in/factories/factory-01/results?month=2026-10');
    expect(forwardTarget('/factories/factory-01/machines/loom-07/', '', o)).toBe('https://app.floorbeat.in/factories/factory-01/machines/loom-07/');
  });

  it('sends password-reset links to the app with their token', () => {
    expect(forwardTarget('/reset-password', '?token=a.b-c_d&factory=mill-01', o)).toBe('https://app.floorbeat.in/reset-password?token=a.b-c_d&factory=mill-01');
  });

  it('sends staff pages to the staff console', () => {
    expect(forwardTarget('/internal', '', o)).toBe('https://ops.floorbeat.in/internal');
    expect(forwardTarget('/internal/login', '', o)).toBe('https://ops.floorbeat.in/internal/login');
  });

  it('leaves the website\'s own pages alone', () => {
    for (const p of ['/', '/login', '/login/staff', '/roi', '/partners', '/styles.css', '/f', '/factories', '/fx/a']) {
      expect(forwardTarget(p, '', o)).toBeNull();
    }
  });

  it('never builds a strange address', () => {
    for (const p of ['/f//evil.com', '/f/../x', '/f/a b', '/f/a/../../x', '/factories/a.b', '/internal/..']) {
      expect(forwardTarget(p, '', o)).toBeNull();
    }
    expect(forwardTarget(`/f/${'a'.repeat(65)}`, '', o)).toBeNull();
  });
});

describe('production: each factory has its own address (<id>.floorbeat.in)', () => {
  it('a factory\'s origin; an ID that cannot be an address keeps the app', () => {
    expect(factoryOrigin('factory-01', prod)).toBe('https://factory-01.floorbeat.in');
    expect(factoryOrigin('Factory-01', prod)).toBe('https://factory-01.floorbeat.in');
    expect(factoryOrigin('f_2', prod)).toBe('https://app.floorbeat.in');
    expect(factoryOrigin('factory-01', origins)).toBe('https://app.floorbeat.in');   // stage, dev: as before
  });

  it('lost-subdomain links go to the factory\'s plain address (which leads into the app, at that factory)', () => {
    expect(forwardTarget('/f/factory-01/login', '', prod)).toBe('https://factory-01.floorbeat.in/login');
    expect(forwardTarget('/f/factory-01/login', '?next=%2Fenergy', prod)).toBe('https://factory-01.floorbeat.in/login?next=%2Fenergy');
    expect(forwardTarget('/f/factory-01', '?next=%2Fenergy', prod)).toBe('https://factory-01.floorbeat.in/?next=%2Fenergy');
    expect(forwardTarget('/factories/factory-01/results', '?month=2026-10', prod)).toBe('https://factory-01.floorbeat.in/results?month=2026-10');
  });

  it('reset links: a factory account\'s to its address, a staff account\'s to the staff console', () => {
    expect(forwardTarget('/reset-password', '?token=t&factory=factory-01', prod)).toBe('https://factory-01.floorbeat.in/reset-password?token=t&factory=factory-01');
    expect(forwardTarget('/reset-password', '?token=t', prod)).toBe('https://ops.floorbeat.in/reset-password?token=t');
    expect(forwardTarget('/reset-password', '?token=t', origins)).toBe('https://app.floorbeat.in/reset-password?token=t');   // stage, dev
  });
});

describe('stage and dev: their factories have addresses too (<id>.stage.floorbeat.in, <id>.dev.floorbeat.in)', () => {
  it('lost-subdomain links go to the stage factory; a staff reset to stage-ops', () => {
    expect(forwardTarget('/f/factory-01/login', '', stage)).toBe('https://factory-01.stage.floorbeat.in/login');
    expect(forwardTarget('/reset-password', '?token=t', stage)).toBe('https://stage-ops.floorbeat.in/reset-password?token=t');
  });
});


describe('short links', () => {
  it('floorbeat.in/apk goes to the apps page, in any case, with or without a slash', () => {
    expect(shortLink('/apk')).toBe('/app');
    expect(shortLink('/APK/')).toBe('/app');
    expect(shortLink('/download')).toBe('/app');
    // the one app's file itself and every other page are left alone
    expect(shortLink('/downloads/floorbeat.apk')).toBeNull();
    expect(shortLink('/app')).toBeNull();
    expect(shortLink('/')).toBeNull();
  });

  it('the two apps\' old downloads lead to the one app\'s (FloorBeat 3.0.0)', () => {
    expect(shortLink('/downloads/floorbeat-alerts.apk')).toBe('/downloads/floorbeat.apk');
    expect(shortLink('/downloads/floorbeat-dashboard.apk')).toBe('/downloads/floorbeat.apk');
    expect(shortLink('/downloads/FloorBeat-Alerts.apk')).toBe('/downloads/floorbeat.apk');
  });
});
