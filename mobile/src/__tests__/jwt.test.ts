import { jwtClaims } from '../lib/jwt';

const b64url = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const token = (claims: unknown) => `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(claims)}.c2lnbmF0dXJl`;

describe('jwtClaims: what a session token says about itself', () => {
  it('reads the claims of a refresh token (the plant the session is at)', () => {
    const claims = jwtClaims(token({ typ: 'refresh', role: 'admin', factory_id: 'factory-pune-01', sub: 'u1', jti: 'j1', iat: 1, exp: 2 }));
    expect(claims).toMatchObject({ typ: 'refresh', factory_id: 'factory-pune-01', sub: 'u1' });
  });

  it('reads payloads of every length (base64 padding) and both alphabets', () => {
    for (const id of ['a', 'ab', 'abc', 'abcd', 'inani-marbles', '>>>???']) {
      expect(jwtClaims(token({ factory_id: id }))?.factory_id).toBe(id);
    }
    const standard = token({ factory_id: '>>>???' }).replace(/-/g, '+').replace(/_/g, '/');
    expect(jwtClaims(standard)?.factory_id).toBe('>>>???');
  });

  it('is null for anything that is not a token', () => {
    for (const bad of [null, undefined, '', 'abc', 'a.b', 'a.b.c.d', 'a.!!!.c', `a.${Buffer.from('not json').toString('base64')}.c`, `a.${Buffer.from('[1]').toString('base64')}.c`, `a.${Buffer.from('"x"').toString('base64')}.c`]) {
      expect(jwtClaims(bad as string)).toBeNull();
    }
  });
});
