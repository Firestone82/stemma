import { qrPath } from './qr';
import { SETTINGS_PAGE, settingsPageSvg } from './settings-page';

describe('qrPath', () => {
  it('draws a short address as a small code, finder patterns in its corners', () => {
    const qr = qrPath('https://example.org/stemma/#/print?person=I1&paper=A2');
    expect(qr.size).toBeGreaterThanOrEqual(21);
    expect((qr.size - 17) % 4).toBe(0);
    // The top-left finder pattern starts with a run of seven dark modules.
    expect(qr.d.startsWith('M0,0h7v1h-7z')).toBe(true);
  });

  it('grows with the text', () => {
    const short = qrPath('https://example.org/#/print');
    const long = qrPath(`https://example.org/#/print?title=${'x'.repeat(400)}`);
    expect(long.size).toBeGreaterThan(short.size);
  });
});

describe('settingsPageSvg', () => {
  const sheet = { title: 'Print settings', subtitle: 'again', sections: [{ heading: 'Page', rows: [['Paper', 'A2'] as [string, string]] }], footer: 'Made' };

  it('has no QR code without a link', () => {
    expect(settingsPageSvg(sheet)).not.toContain('crispEdges');
  });

  it('draws the link as a QR code at the foot of the page, with its note beside it', () => {
    const svg = settingsPageSvg({ ...sheet, qr: qrPath('https://example.org/#/print?person=I1'), qrNote: 'Scan\nagain' });
    expect(svg).toContain('crispEdges');
    expect(svg).toContain('>Scan</text>');
    expect(svg).toContain('>again</text>');
    const at = /translate\(([\d.]+) ([\d.]+)\)/.exec(svg)!;
    expect(Number(at[1])).toBeGreaterThan(SETTINGS_PAGE.w / 2);
    expect(Number(at[2])).toBeGreaterThan(SETTINGS_PAGE.h - 200);
  });
});
