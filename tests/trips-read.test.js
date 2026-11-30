import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import starterTrips from '../src/db/seeds/trips.json' with { type: 'json' };

// Starter trips are found by their custom id, which never changes, instead of
// the _id MongoDB generates every time the test data is restored. The driver
// writes that _id into the seed objects when it inserts them, so it is left
// out of the expected record.
const starterTrip = (id) => {
  const { _id, ...fields } = starterTrips.find((trip) => trip.id === id);

  return fields;
};
const starterIds = starterTrips.map((trip) => trip.id).sort();

describe('GET /api/trips (the list of trips)', () => {
  test('returns 200 JSON with every starter trip when the page is large enough', async () => {
    const response = await request(app).get('/api/trips?limit=50');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body.trips).toHaveLength(starterTrips.length);
    expect(response.body.trips.map((trip) => trip.id).sort()).toEqual(starterIds);
    expect(response.body.meta.totalItems).toBe(starterTrips.length);
  });

  test('gives every trip the fields the trip list needs', async () => {
    const response = await request(app).get('/api/trips?limit=50');

    for (const trip of response.body.trips) {
      expect(trip).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          name: expect.any(String),
          region: expect.any(String),
          startStation: expect.any(String),
          endStation: expect.any(String),
          duration: expect.any(String),
          distance: expect.any(Number),
          bestSeason: expect.any(String)
        })
      );
    }
  });

  test('returns the seeded values of a known trip unchanged', async () => {
    const response = await request(app).get('/api/trips?limit=50');
    const alpine = response.body.trips.find((trip) => trip.id === 'alpine-panorama');

    expect(alpine).toMatchObject({
      name: 'Alpine Panorama Express',
      region: 'central',
      startStation: 'nagoya',
      endStation: 'toyama',
      duration: '4.5 hours',
      distance: 180,
      bestSeason: 'autumn'
    });
  });

  test('includes a trip that was added to the test database', async () => {
    await getDb().collection('trips').insertOne({
      id: 'test-lake-line',
      name: 'Test Lake Line',
      region: 'central',
      startStation: 'matsumoto',
      endStation: 'nagano',
      duration: '1 hour',
      distance: 60,
      bestSeason: 'summer'
    });

    const response = await request(app).get('/api/trips?limit=50');

    expect(response.status).toBe(200);
    expect(response.body.meta.totalItems).toBe(starterTrips.length + 1);
    expect(response.body.trips).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'test-lake-line', name: 'Test Lake Line' })])
    );
  });

  test('returns 200 and an empty list when there are no trips', async () => {
    await getDb().collection('trips').deleteMany({});

    const response = await request(app).get('/api/trips');

    expect(response.status).toBe(200);
    expect(response.body.trips).toEqual([]);
    expect(response.body.meta).toMatchObject({ totalItems: 0, totalPages: 0 });
  });
});

describe('GET /api/trips/:id (one trip)', () => {
  test('returns 200 JSON with the full seeded record of a known trip', async () => {
    const response = await request(app).get('/api/trips/alpine-panorama');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body).toMatchObject(starterTrip('alpine-panorama'));
  });

  test.each(starterIds)('finds the starter trip %s by its id', async (id) => {
    const response = await request(app).get(`/api/trips/${id}`);

    expect(response.status).toBe(200);
    expect(response.body.id).toBe(id);
    expect(response.body.name).toBe(starterTrip(id).name);
  });

  test('answers with the record that is stored in the database', async () => {
    const stored = await getDb().collection('trips').findOne({ id: 'romantic-gorge' });

    const response = await request(app).get('/api/trips/romantic-gorge');

    expect(response.status).toBe(200);
    expect(response.body._id).toBe(String(stored._id));
    expect(response.body).toMatchObject({
      name: stored.name,
      description: stored.description,
      highlights: stored.highlights,
      operatingMonths: stored.operatingMonths
    });
  });

  test('returns 404 with an error message for a trip id that does not exist', async () => {
    const response = await request(app).get('/api/trips/no-such-trip');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body).toEqual({ error: 'Trip not found' });
  });

  test('returns 404 for part of a real trip id', async () => {
    const response = await request(app).get('/api/trips/alpine');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Trip not found' });
  });

  test('returns 404 once the trip has been removed from the database', async () => {
    await getDb().collection('trips').deleteOne({ id: 'gorge-explorer' });

    const response = await request(app).get('/api/trips/gorge-explorer');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Trip not found' });
  });
});
