import bcrypt from 'bcryptjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { User } from '../src/models/User.js';
import { loginUser } from '../src/services/authService.js';

describe('loginUser', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses a real, valid cost-12 dummy hash that rejects incorrect passwords and returns generic INVALID_CREDENTIALS', async () => {
    const lean = vi.fn().mockResolvedValue(null);
    const select = vi.fn().mockReturnValue({ lean });
    vi.spyOn(User, 'findOne').mockReturnValue({ select });
    const compare = vi.spyOn(bcrypt, 'compare');

    await expect(
      loginUser({
        email: 'missing@sealdiff.example',
        password: 'synthetic-password-123',
        jwtSecret: 'test-jwt-secret-minimum-32-chars'
      })
    ).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });

    expect(compare).toHaveBeenCalledOnce();
    const [, dummyHash] = compare.mock.calls[0];
    expect(dummyHash).toMatch(/^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/);
    expect(bcrypt.getRounds(dummyHash)).toBe(12);
    await expect(compare.mock.results[0].value).resolves.toBe(false);
  });
});
