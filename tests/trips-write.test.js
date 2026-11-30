import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import { signInAs } from './helpers/sign-in.js';

const STARTER_TRIP_COUNT = 6;

const trips = () => getDb().collection('trips');

// A trip that is not in the starter data. A function, so no test can change
// the object another test uses.
const newTrip = () => ({
  id: 'test-fuji-loop',
  name: 'Fuji Five Lakes Loop',
  description: 'A test trip to the lakes at the foot of Mount Fuji.',
  region: 'central',
  startStation: 'otsuki',
  endStation: 'kawaguchiko',
  duration: '1 hour',
  distance: 26.6,
  bestSeason: 'winter',
  highlights: ['Mount Fuji views'],
  operatingMonths: [1, 2, 3, 11, 12]
});

describe('POST /api/trips', () => {
  test('an admin creates a trip: 201, the new trip in the body and the trip saved', async () => {
    const admin = await signInAs('admin');

    const response = await admin.post('/api/trips').send(newTrip());

    expect(response.status).toBe(201);
    expect(response.headers.location).toBe('/api/trips/test-fuji-loop');
    expect(response.body).toMatchObject(newTrip());
    expect(response.body._id).toEqual(expect.any(String));

    const saved = await trips().findOne({ id: 'test-fuji-loop' });
    expect(saved).toMatchObject(newTrip());
    expect(await trips().countDocuments()).toBe(STARTER_TRIP_COUNT + 1);
  });

  test('the new trip can be read back through the public API', async () => {
    const admin = await signInAs('admin');
    await admin.post('/api/trips').send(newTrip());

    const response = await request(app).get('/api/trips/test-fuji-loop');

    expect(response.status).toBe(200);
    expect(response.body.name).toBe('Fuji Five Lakes Loop');
  });

  test('saves the region and season in lowercase so the trip filters find the trip', async () => {
    const admin = await signInAs('admin');

    const response = await admin
      .post('/api/trips')
      .send({ ...newTrip(), region: 'Central', bestSeason: ' Winter ' });

    expect(response.status).toBe(201);

    const saved = await trips().findOne({ id: 'test-fuji-loop' });
    expect(saved).toMatchObject({ region: 'central', bestSeason: 'winter' });

    const filtered = await request(app).get('/api/trips?region=central&season=winter');
    expect(filtered.body.trips.map((trip) => trip.id)).toEqual(['test-fuji-loop']);
  });

  test('answers 400 and saves nothing when required fields are missing', async () => {
    const admin = await signInAs('admin');

    const response = await admin
      .post('/api/trips')
      .send({ id: 'test-half-trip', name: 'Half a Trip' });

    expect(response.status).toBe(400);
    expect(response.body.message).toContain('Missing or invalid fields');
    expect(response.body.message).toContain('region');
    expect(response.body.message).toContain('distance');
    expect(await trips().findOne({ id: 'test-half-trip' })).toBeNull();
    expect(await trips().countDocuments()).toBe(STARTER_TRIP_COUNT);
  });

  test('answers 400 and saves nothing for a negative distance', async () => {
    const admin = await signInAs('admin');

    const response = await admin.post('/api/trips').send({ ...newTrip(), distance: -5 });

    expect(response.status).toBe(400);
    expect(response.body.message).toContain('distance');
    expect(await trips().findOne({ id: 'test-fuji-loop' })).toBeNull();
  });

  test('answers 409 for an id that is already used and leaves that trip unchanged', async () => {
    const admin = await signInAs('admin');

    const response = await admin
      .post('/api/trips')
      .send({ ...newTrip(), id: 'alpine-panorama' });

    expect(response.status).toBe(409);
    expect(response.body.message).toBe('A trip with that id already exists');

    const original = await trips().findOne({ id: 'alpine-panorama' });
    expect(original.name).toBe('Alpine Panorama Express');
    expect(await trips().countDocuments({ id: 'alpine-panorama' })).toBe(1);
  });

  test('answers 401 when signed out and saves nothing', async () => {
    const response = await request(app).post('/api/trips').send(newTrip());

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ message: 'Authentication required' });
    expect(await trips().countDocuments()).toBe(STARTER_TRIP_COUNT);
  });

  test('answers 403 for a signed-in customer and saves nothing', async () => {
    const customer = await signInAs('customer');

    const response = await customer.post('/api/trips').send(newTrip());

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ message: 'Forbidden' });
    expect(await trips().countDocuments()).toBe(STARTER_TRIP_COUNT);
  });
});

describe('PUT /api/trips/:id', () => {
  test('an admin updates a trip: 200, the changes in the body and the changes saved', async () => {
    const admin = await signInAs('admin');

    const response = await admin
      .put('/api/trips/sakura-valley')
      .send({ name: 'Sakura Valley Express', distance: 64 });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: 'sakura-valley',
      name: 'Sakura Valley Express',
      distance: 64
    });

    const saved = await trips().findOne({ id: 'sakura-valley' });
    expect(saved).toMatchObject({
      name: 'Sakura Valley Express',
      distance: 64,
      // Fields that were not sent keep their starter values.
      region: 'kansai',
      startStation: 'osaka',
      endStation: 'wakayama',
      bestSeason: 'spring'
    });
  });

  test('ignores the id, which cannot be changed', async () => {
    const admin = await signInAs('admin');

    const response = await admin
      .put('/api/trips/sakura-valley')
      .send({ id: 'test-new-id', name: 'Renamed Trip' });

    expect(response.status).toBe(200);
    expect(response.body.id).toBe('sakura-valley');
    expect(await trips().findOne({ id: 'test-new-id' })).toBeNull();
    expect((await trips().findOne({ id: 'sakura-valley' })).name).toBe('Renamed Trip');
  });

  test('answers 400 when there is nothing to update', async () => {
    const admin = await signInAs('admin');

    const response = await admin.put('/api/trips/sakura-valley').send({});

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ message: 'Send at least one field to update.' });
    expect((await trips().findOne({ id: 'sakura-valley' })).name).toBe('Sakura Valley Limited');
  });

  test('answers 400 for an invalid value and keeps the saved value', async () => {
    const admin = await signInAs('admin');

    const response = await admin.put('/api/trips/sakura-valley').send({ distance: -5 });

    expect(response.status).toBe(400);
    expect(response.body.message).toContain('distance');
    expect((await trips().findOne({ id: 'sakura-valley' })).distance).toBe(63);
  });

  test('answers 404 for a trip that does not exist and creates nothing', async () => {
    const admin = await signInAs('admin');

    const response = await admin.put('/api/trips/no-such-trip').send({ name: 'Ghost Train' });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ message: 'Trip not found' });
    expect(await trips().findOne({ id: 'no-such-trip' })).toBeNull();
    expect(await trips().countDocuments()).toBe(STARTER_TRIP_COUNT);
  });

  test('answers 401 when signed out and changes nothing', async () => {
    const response = await request(app)
      .put('/api/trips/sakura-valley')
      .send({ name: 'Changed While Signed Out' });

    expect(response.status).toBe(401);
    expect((await trips().findOne({ id: 'sakura-valley' })).name).toBe('Sakura Valley Limited');
  });

  test('answers 403 for a signed-in customer and changes nothing', async () => {
    const customer = await signInAs('customer');

    const response = await customer
      .put('/api/trips/sakura-valley')
      .send({ name: 'Changed By A Customer' });

    expect(response.status).toBe(403);
    expect((await trips().findOne({ id: 'sakura-valley' })).name).toBe('Sakura Valley Limited');
  });
});

describe('DELETE /api/trips/:id', () => {
  test('an admin deletes a trip: 204 with no body and the trip removed', async () => {
    const admin = await signInAs('admin');

    const response = await admin.delete('/api/trips/winter-wetlands');

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(await trips().findOne({ id: 'winter-wetlands' })).toBeNull();
    expect(await trips().countDocuments()).toBe(STARTER_TRIP_COUNT - 1);
  });

  test('removes only that trip, and the API then answers 404 for it', async () => {
    const admin = await signInAs('admin');

    await admin.delete('/api/trips/winter-wetlands');

    const remaining = await trips().find({}).toArray();
    expect(remaining.map((trip) => trip.id).sort()).toEqual([
      'alpine-panorama',
      'coastal-breeze',
      'gorge-explorer',
      'romantic-gorge',
      'sakura-valley'
    ]);

    const response = await request(app).get('/api/trips/winter-wetlands');
    expect(response.status).toBe(404);
  });

  test('answers 404 for a trip that does not exist and deletes nothing', async () => {
    const admin = await signInAs('admin');

    const response = await admin.delete('/api/trips/no-such-trip');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ message: 'Trip not found' });
    expect(await trips().countDocuments()).toBe(STARTER_TRIP_COUNT);
  });

  test('answers 401 when signed out and deletes nothing', async () => {
    const response = await request(app).delete('/api/trips/winter-wetlands');

    expect(response.status).toBe(401);
    expect(await trips().findOne({ id: 'winter-wetlands' })).not.toBeNull();
  });

  test('answers 403 for a signed-in customer and deletes nothing', async () => {
    const customer = await signInAs('customer');

    const response = await customer.delete('/api/trips/winter-wetlands');

    expect(response.status).toBe(403);
    expect(await trips().findOne({ id: 'winter-wetlands' })).not.toBeNull();
  });
});
