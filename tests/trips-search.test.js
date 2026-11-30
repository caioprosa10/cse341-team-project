import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import starterTrips from '../src/db/seeds/trips.json' with { type: 'json' };

/*
 * These tests do not copy the expected trips into the file. They ask the
 * temporary database which trips should match, in the order the API promises
 * (by name, then _id), and compare the API response with that answer.
 */
const trips = () => getDb().collection('trips');

const idsFromDb = async (filter = {}) => {
  const matching = await trips().find(filter).sort({ name: 1, _id: 1 }).toArray();

  return matching.map((trip) => trip.id);
};

const idsOf = (response) => response.body.trips.map((trip) => trip.id);

const keywordFilter = (keyword) => {
  const pattern = new RegExp(keyword, 'i');

  return { $or: [{ name: pattern }, { description: pattern }] };
};

// Twelve extra trips in a region of their own: more than one default page.
const addTohokuTrips = async () => {
  const extra = Array.from({ length: 12 }, (_, index) => ({
    id: `test-tohoku-${String(index).padStart(2, '0')}`,
    name: `Tohoku Test Trip ${String(index).padStart(2, '0')}`,
    description: 'A test trip through the rice fields of Tohoku.',
    region: 'tohoku',
    startStation: 'sendai',
    endStation: 'yamagata',
    duration: '1 hour',
    distance: 58,
    bestSeason: 'summer'
  }));

  await trips().insertMany(extra);
};

describe('GET /api/trips pages: records and metadata', () => {
  test('a full first page holds the first trips by name and says there is a next page', async () => {
    const response = await request(app).get('/api/trips?page=1&limit=3');

    expect(response.status).toBe(200);
    expect(idsOf(response)).toEqual((await idsFromDb()).slice(0, 3));
    expect(response.body.meta).toMatchObject({
      page: 1,
      limit: 3,
      totalItems: 6,
      totalPages: 2,
      hasPreviousPage: false,
      hasNextPage: true
    });
  });

  test('the last page holds fewer trips than the limit', async () => {
    const response = await request(app).get('/api/trips?page=2&limit=4');

    expect(response.status).toBe(200);
    expect(response.body.trips).toHaveLength(2);
    expect(idsOf(response)).toEqual((await idsFromDb()).slice(4));
    expect(response.body.meta).toMatchObject({
      page: 2,
      limit: 4,
      totalItems: 6,
      totalPages: 2,
      hasPreviousPage: true,
      hasNextPage: false
    });
  });

  test('walking every page with limit=1 returns each trip once, in name order', async () => {
    const expected = await idsFromDb();
    const seen = [];

    for (let page = 1; page <= expected.length; page += 1) {
      const response = await request(app).get(`/api/trips?page=${page}&limit=1`);

      expect(response.body.meta).toMatchObject({
        page,
        totalPages: expected.length,
        hasPreviousPage: page > 1,
        hasNextPage: page < expected.length
      });
      seen.push(...idsOf(response));
    }

    expect(seen).toEqual(expected);
  });

  test('returns whole trip records, not just their names', async () => {
    const response = await request(app).get('/api/trips?limit=3');

    for (const trip of response.body.trips) {
      // The driver writes the generated _id into the seed objects when it
      // inserts them, so the _id is left out of the expected record.
      const { _id, ...seeded } = starterTrips.find((starter) => starter.id === trip.id);

      expect(trip).toMatchObject(seeded);
    }
  });

  test('with the default limit of 10, twelve trips in a region fill one page and two on the next', async () => {
    await addTohokuTrips();

    const first = await request(app).get('/api/trips?region=tohoku');
    const second = await request(app).get('/api/trips?region=tohoku&page=2');
    const expected = await idsFromDb({ region: 'tohoku' });

    expect(idsOf(first)).toEqual(expected.slice(0, 10));
    expect(first.body.meta).toMatchObject({
      page: 1,
      limit: 10,
      totalItems: 12,
      totalPages: 2,
      hasNextPage: true
    });

    expect(second.body.trips).toHaveLength(2);
    expect(idsOf(second)).toEqual(expected.slice(10));
    expect(second.body.meta).toMatchObject({
      page: 2,
      totalItems: 12,
      hasPreviousPage: true,
      hasNextPage: false,
      filters: { region: 'tohoku', season: null, q: null }
    });
  });
});

describe('GET /api/trips filters: region and season', () => {
  test.each(['central', 'hokkaido', 'kansai', 'northern'])(
    'region=%s returns exactly the trips in that region',
    async (region) => {
      const response = await request(app).get(`/api/trips?region=${region}`);
      const expected = await idsFromDb({ region });

      expect(response.status).toBe(200);
      expect(expected.length).toBeGreaterThan(0);
      expect(idsOf(response)).toEqual(expected);
      expect(response.body.trips.every((trip) => trip.region === region)).toBe(true);
      expect(response.body.meta).toMatchObject({
        totalItems: expected.length,
        filters: { region, season: null, q: null }
      });
    }
  );

  test.each(['autumn', 'spring', 'summer', 'winter'])(
    'season=%s returns exactly the trips best in that season',
    async (season) => {
      const response = await request(app).get(`/api/trips?season=${season}`);
      const expected = await idsFromDb({ bestSeason: season });

      expect(response.status).toBe(200);
      expect(expected.length).toBeGreaterThan(0);
      expect(idsOf(response)).toEqual(expected);
      expect(response.body.trips.every((trip) => trip.bestSeason === season)).toBe(true);
      expect(response.body.meta).toMatchObject({
        totalItems: expected.length,
        filters: { region: null, season, q: null }
      });
    }
  );
});

describe('GET /api/trips keyword search', () => {
  test.each(['train', 'views', 'mountain', 'snow'])(
    'q=%s returns the trips with that word in the name or description',
    async (keyword) => {
      const response = await request(app).get(`/api/trips?q=${keyword}`);
      const expected = await idsFromDb(keywordFilter(keyword));

      expect(response.status).toBe(200);
      expect(expected.length).toBeGreaterThan(0);
      expect(idsOf(response)).toEqual(expected);

      for (const trip of response.body.trips) {
        const text = `${trip.name} ${trip.description}`.toLowerCase();
        expect(text).toContain(keyword);
      }

      expect(response.body.meta).toMatchObject({
        totalItems: expected.length,
        filters: { q: keyword }
      });
    }
  );

  test('finds the same trips whatever the case of the keyword', async () => {
    const lower = await request(app).get('/api/trips?q=views');
    const mixed = await request(app).get('/api/trips?q=ViEwS');

    expect(idsOf(mixed)).toEqual(idsOf(lower));
    expect(mixed.body.meta.totalItems).toBe(lower.body.meta.totalItems);
  });

  test('finds a trip added to the database by a word in its description', async () => {
    await addTohokuTrips();

    const response = await request(app).get('/api/trips?q=rice%20fields&limit=50');

    expect(idsOf(response)).toEqual(await idsFromDb({ region: 'tohoku' }));
    expect(response.body.meta.totalItems).toBe(12);
  });
});

describe('GET /api/trips filters, search and paging together', () => {
  test('region, season and keyword must all match', async () => {
    const response = await request(app).get('/api/trips?region=kansai&season=autumn&q=views');
    const expected = await idsFromDb({
      region: 'kansai',
      bestSeason: 'autumn',
      ...keywordFilter('views')
    });

    expect(idsOf(response)).toEqual(expected);
    expect(idsOf(response)).toEqual(['romantic-gorge']);
    expect(response.body.meta.filters).toEqual({ region: 'kansai', season: 'autumn', q: 'views' });
  });

  test('pages through a keyword search', async () => {
    const expected = await idsFromDb(keywordFilter('views'));
    const first = await request(app).get('/api/trips?q=views&limit=2&page=1');
    const second = await request(app).get('/api/trips?q=views&limit=2&page=2');

    expect(idsOf(first)).toEqual(expected.slice(0, 2));
    expect(idsOf(second)).toEqual(expected.slice(2));
    expect(second.body.trips.length).toBeLessThan(2);
    expect(second.body.meta).toMatchObject({
      page: 2,
      limit: 2,
      totalItems: expected.length,
      totalPages: 2,
      hasPreviousPage: true,
      hasNextPage: false
    });
  });
});

describe('GET /api/trips with no matching trips', () => {
  test('a keyword that matches nothing returns 200, no trips and zero totals', async () => {
    const response = await request(app).get('/api/trips?q=zzz');

    expect(response.status).toBe(200);
    expect(response.body.trips).toEqual([]);
    expect(response.body.meta).toEqual({
      page: 1,
      limit: 10,
      totalItems: 0,
      totalPages: 0,
      hasPreviousPage: false,
      hasNextPage: false,
      filters: { region: null, season: null, q: 'zzz' }
    });
  });

  test('a region and keyword that exist but never together return no trips', async () => {
    const response = await request(app).get('/api/trips?region=kansai&q=snow');

    expect(response.status).toBe(200);
    expect(response.body.trips).toEqual([]);
    expect(response.body.meta).toMatchObject({
      totalItems: 0,
      totalPages: 0,
      filters: { region: 'kansai', q: 'snow' }
    });
  });

  test('a page past the end of a filtered list is empty but keeps the totals', async () => {
    const response = await request(app).get('/api/trips?season=autumn&limit=2&page=3');

    expect(response.status).toBe(200);
    expect(response.body.trips).toEqual([]);
    expect(response.body.meta).toMatchObject({
      page: 3,
      totalItems: await trips().countDocuments({ bestSeason: 'autumn' }),
      totalPages: 2,
      hasPreviousPage: true,
      hasNextPage: false
    });
  });
});
