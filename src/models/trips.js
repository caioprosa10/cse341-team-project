// src/models/trips.js
import trip from './schemas/trips.js';

const getTripById = async (id) => {
    return trip.findOne({ id }).lean();
};

const getAllTrips = async () => {
    return trip.find({}).sort({ name: 1 }).lean();
};

/**
 * One page of the trips that match a filter, sorted by name, and the number
 * of matching trips in total.
 *
 * The _id is a tie breaker: two trips with the same name would otherwise come
 * back in any order, and a trip could show up on two pages or on none.
 *
 * The count runs first so that a page past the end never sends Mongo a huge
 * skip value; it simply answers with no trips.
 *
 * @param {{ filter?: object, skip: number, limit: number }} options
 */
const getTripsPage = async ({ filter = {}, skip, limit }) => {
    const totalItems = await trip.countDocuments(filter);

    if (skip >= totalItems) {
        return { trips: [], totalItems };
    }

    const trips = await trip
        .find(filter)
        .sort({ name: 1, _id: 1 })
        .skip(skip)
        .limit(limit)
        .lean();

    return { trips, totalItems };
};

/**
 * The regions and seasons that exist in the trips, sorted. They fill the
 * dropdowns on the trip list and are the only values the filters accept.
 */
const getTripFilterOptions = async () => {
    const [regions, seasons] = await Promise.all([
        trip.distinct('region'),
        trip.distinct('bestSeason')
    ]);

    return { regions: regions.sort(), seasons: seasons.sort() };
};

const UPDATABLE = [
    'name',
    'description',
    'region',
    'startStation',
    'endStation',
    'duration',
    'distance',
    'bestSeason'
];

const updateTrip = async (id, changes) => {
    const allowed = {};

    for (const field of UPDATABLE) {
        if (changes[field] !== undefined && changes[field] !== '') {
            allowed[field] = changes[field];
        }
    }

    if (Object.keys(allowed).length === 0) {
        return null;
    }

    return trip.findOneAndUpdate({ id }, allowed, { new: true, runValidators: true }).lean();
};

// Everything an admin can set when creating a trip. The timestamps and _id
// are left to Mongoose.
const CREATABLE = ['id', ...UPDATABLE, 'highlights', 'operatingMonths', 'imageUrl'];

// The trip filters compare region and season with lowercase values, so they
// are saved in lowercase. Otherwise a trip saved as "Kansai" could never be
// found with ?region=kansai.
const LOWERCASE = ['region', 'bestSeason'];

/**
 * Saves a new trip. Mongoose checks the required fields and the types, and
 * throws a ValidationError when one is missing or wrong.
 */
const createTrip = async (data = {}) => {
    const fields = {};

    for (const field of CREATABLE) {
        if (data[field] !== undefined) {
            fields[field] = data[field];
        }
    }

    for (const field of LOWERCASE) {
        if (typeof fields[field] === 'string') {
            fields[field] = fields[field].trim().toLowerCase();
        }
    }

    const created = await trip.create(fields);

    return trip.findById(created._id).lean();
};

const deleteTrip = async (id) => {
    const removed = await trip.findOneAndDelete({ id }).lean();

    return Boolean(removed);
};

export { createTrip, deleteTrip, getAllTrips, getTripById, getTripFilterOptions, getTripsPage, updateTrip };
