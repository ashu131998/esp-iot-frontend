import { alertPage, appPath, inboxPath, isNativePage, pageOfLink, pathOnly } from '../lib/links';

describe('pageOfLink: what an address from outside opens', () => {
  it('opens the app address at its own page, query kept', () => {
    expect(pageOfLink('https://dashboard.floorbeat.in/inbox/alerts/ntf-1')).toBe('/inbox/alerts/ntf-1');
    expect(pageOfLink('https://dashboard.floorbeat.in/overview?from=x')).toBe('/overview?from=x');
    expect(pageOfLink('https://dashboard.floorbeat.in')).toBe('/');
    expect(pageOfLink('https://DASHBOARD.floorbeat.in:443/energy')).toBe('/energy');
    expect(pageOfLink('https://dashboard.stage.floorbeat.in/ims/stock')).toBe('/ims/stock');
  });

  it('opens a link to the alerts old address at its place in the inbox', () => {
    expect(pageOfLink('https://alerts.floorbeat.in/alerts/ntf-1')).toBe('/inbox/alerts/ntf-1');
    expect(pageOfLink('https://alerts.floorbeat.in/')).toBe('/inbox');
    expect(pageOfLink('https://alerts.floorbeat.in')).toBe('/inbox');
    expect(pageOfLink('https://alerts.floorbeat.in/settings?x=1')).toBe('/inbox/settings?x=1');
  });

  it('takes the app scheme and bare paths', () => {
    expect(pageOfLink('floorbeat://inbox/alerts/ntf-2')).toBe('/inbox/alerts/ntf-2');
    expect(pageOfLink('floorbeat:///')).toBe('/');
    expect(pageOfLink('/inbox')).toBe('/inbox');
  });

  it('never opens another site, or a path that reads as one', () => {
    expect(pageOfLink('https://evil.example/inbox')).toBeNull();
    expect(pageOfLink('http://dashboard.floorbeat.in/inbox')).toBeNull();
    expect(pageOfLink('//evil.example/x')).toBeNull();
    expect(pageOfLink('/\\evil.example')).toBeNull();
    expect(pageOfLink('javascript:alert(1)')).toBeNull();
    expect(pageOfLink('')).toBeNull();
    expect(pageOfLink(null)).toBeNull();
  });
});

describe('isNativePage: what 4.0.0 draws itself', () => {
  it('draws the home screen, the alerts and the plant pages', () => {
    for (const p of ['/', '/inbox', '/inbox/', '/inbox/alerts/ntf-1', '/inbox/settings', '/inbox/stops?x=1', '/plants/alerts', '/overall/dashboard', '/plants/stock', '/overall/attendance']) {
      expect(isNativePage(p)).toBe(true);
    }
  });

  it('leaves every other page to the web view', () => {
    for (const p of ['/overview', '/energy', '/ims/stock', '/attendance', '/devices', '/inboxes', '/plants/other', '/plants', '/api/auth/handoff']) {
      expect(isNativePage(p)).toBe(false);
    }
  });
});

describe('the small helpers', () => {
  it('reads paths', () => {
    expect(pathOnly('/inbox/?x=1')).toBe('/inbox');
    expect(pathOnly('/')).toBe('/');
    expect(appPath('/a\u0000b')).toBeNull();
    expect(inboxPath('/alerts/ntf-1')).toBe('/inbox/alerts/ntf-1');
    expect(inboxPath('/inbox/settings')).toBe('/inbox/settings');
    expect(alertPage('ntf-1')).toBe('/inbox/alerts/ntf-1');
    expect(alertPage('../x')).toBeNull();
  });
});
