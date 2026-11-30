import request from 'supertest';
import app from '../../app.js';
import { createUser } from '../../src/models/users.js';

const PASSWORD = 'test-password-123';

/**
 * Creates an account with the given role in the temporary test database and
 * signs it in through the real POST /login route. The returned Supertest
 * agent keeps the session cookie, so every request sent with it is made by
 * that signed-in user.
 *
 * The setup clears the database before each test, so call this inside the
 * test (or a beforeEach) that needs the account.
 *
 * @param {'admin'|'customer'} roleName
 */
const signInAs = async (roleName) => {
  const email = `${roleName}@example.test`;

  await createUser({ name: `Test ${roleName}`, email, password: PASSWORD, roleName });

  const agent = request.agent(app);
  const response = await agent.post('/login').type('form').send({ email, password: PASSWORD });

  if (response.status !== 302) {
    throw new Error(`Signing in as ${roleName} failed with status ${response.status}`);
  }

  return agent;
};

export { signInAs };
