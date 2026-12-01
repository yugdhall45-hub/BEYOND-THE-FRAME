import crypto from "node:crypto";
import { Pool } from "pg";
import { hashPassword } from "./auth.js";

let poolInstance = null;
let initPromise = null;

export function getPool() {
  if (poolInstance) return poolInstance;
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is required.");
  }
  const useSsl =
    connectionString.includes("oregon-postgres.render.com") ||
    connectionString.includes("render.com") ||
    connectionString.includes("sslmode=require");

  poolInstance = new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    max: 10,
  });
  return poolInstance;
}

export async function ensureDb() {
  const pool = getPool();
  if (!initPromise) {
    initPromise = initAndSeed(pool).catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return pool;
}

async function initAndSeed(pool) {
  await pool.query(`
    CREATE SCHEMA IF NOT EXISTS beyond_the_frame;

    CREATE TABLE IF NOT EXISTS beyond_the_frame.users_auth (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES beyond_the_frame.users_auth(id) ON DELETE CASCADE,
      token TEXT UNIQUE NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      used BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.profiles (
      id TEXT PRIMARY KEY REFERENCES beyond_the_frame.users_auth(id) ON DELETE CASCADE,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      email TEXT,
      bio TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      is_private BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.photographs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      aspect_ratio TEXT NOT NULL DEFAULT '4/5',
      category TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      date_captured TEXT,
      capture_prompt TEXT NOT NULL,
      personal_meaning TEXT NOT NULL DEFAULT '',
      meaning_revealed BOOLEAN NOT NULL DEFAULT false,
      visibility TEXT NOT NULL DEFAULT 'public',
      is_featured BOOLEAN NOT NULL DEFAULT false,
      moderation_status TEXT NOT NULL DEFAULT 'approved',
      likes_count INTEGER NOT NULL DEFAULT 0,
      interpretations_count INTEGER NOT NULL DEFAULT 0,
      saves_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.interpretations (
      id TEXT PRIMARY KEY,
      photograph_id TEXT NOT NULL REFERENCES beyond_the_frame.photographs(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      emotion TEXT NOT NULL DEFAULT 'Contemplation',
      moderation_status TEXT NOT NULL DEFAULT 'approved',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.comments (
      id TEXT PRIMARY KEY,
      photograph_id TEXT NOT NULL REFERENCES beyond_the_frame.photographs(id) ON DELETE CASCADE,
      interpretation_id TEXT REFERENCES beyond_the_frame.interpretations(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.likes (
      id TEXT PRIMARY KEY,
      photograph_id TEXT NOT NULL REFERENCES beyond_the_frame.photographs(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(photograph_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.follows (
      id TEXT PRIMARY KEY,
      follower_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      following_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(follower_id, following_id)
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.collections (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      is_private BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.collection_items (
      id TEXT PRIMARY KEY,
      collection_id TEXT NOT NULL REFERENCES beyond_the_frame.collections(id) ON DELETE CASCADE,
      photograph_id TEXT NOT NULL REFERENCES beyond_the_frame.photographs(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(collection_id, photograph_id)
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.notifications (
      id TEXT PRIMARY KEY,
      recipient_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      actor_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      photograph_id TEXT REFERENCES beyond_the_frame.photographs(id) ON DELETE CASCADE,
      interpretation_id TEXT REFERENCES beyond_the_frame.interpretations(id) ON DELETE CASCADE,
      message TEXT NOT NULL,
      is_read BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL REFERENCES beyond_the_frame.profiles(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS beyond_the_frame.media_files (
      id TEXT PRIMARY KEY,
      bucket TEXT NOT NULL,
      filename TEXT NOT NULL,
      content_type TEXT NOT NULL,
      data BYTEA NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(bucket, filename)
    );
  `);

  const countRes = await pool.query("SELECT COUNT(*) AS count FROM beyond_the_frame.profiles");
  if (Number(countRes.rows[0]?.count ?? 0) > 0) return;

  const demoPasswordHash = hashPassword("beyondtheframe");
  const now = Date.now();
  const hoursAgo = (h) => new Date(now - h * 3600 * 1000).toISOString();

  const users = [
    {
      id: "11111111-1111-4111-8111-111111111101",
      email: "elena@beyondtheframe.art",
      username: "elena_vance",
      display_name: "Elena Vance",
      bio: "Collecting quiet architectures of light, stairwells, and pauses between destinations. Based in Lisbon.",
      avatar_url: "/seed-images/avatar-elena.jpg",
      location: "Lisbon, Portugal",
      created_at: hoursAgo(400),
    },
    {
      id: "11111111-1111-4111-8111-111111111102",
      email: "marcus@beyondtheframe.art",
      username: "marcus_chen",
      display_name: "Marcus Chen",
      bio: "35mm street observer drawn to rain-slicked reflections, nocturnal bus stops, and fleeting strangers.",
      avatar_url: "/seed-images/avatar-marcus.jpg",
      location: "Taipei / London",
      created_at: hoursAgo(380),
    },
    {
      id: "11111111-1111-4111-8111-111111111103",
      email: "sora@beyondtheframe.art",
      username: "sora_takahashi",
      display_name: "Sora Takahashi",
      bio: "Everyday stillness, ceramic cups, linen curtains, and domestic morning light.",
      avatar_url: "/seed-images/avatar-sora.jpg",
      location: "Kyoto, Japan",
      created_at: hoursAgo(360),
    },
    {
      id: "11111111-1111-4111-8111-111111111104",
      email: "julian@beyondtheframe.art",
      username: "julian_mercer",
      display_name: "Julian Mercer",
      bio: "Architectural shadows, weathered stone, and places that remember who walked through them.",
      avatar_url: "",
      location: "Vienna, Austria",
      created_at: hoursAgo(340),
    },
  ];

  for (const u of users) {
    await pool.query(
      "INSERT INTO beyond_the_frame.users_auth (id, email, password_hash, created_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
      [u.id, u.email, demoPasswordHash, u.created_at]
    );
    await pool.query(
      `INSERT INTO beyond_the_frame.profiles (id, username, display_name, email, bio, avatar_url, location, is_private, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, false, $8, $8) ON CONFLICT DO NOTHING`,
      [u.id, u.username, u.display_name, u.email, u.bio, u.avatar_url, u.location, u.created_at]
    );
    await pool.query(
      "INSERT INTO beyond_the_frame.collections (id, user_id, name, description, is_private, created_at) VALUES ($1, $2, $3, $4, false, $5)",
      [crypto.randomUUID(), u.id, "Saved Moments", "Photographs that stayed with me.", u.created_at]
    );
  }

  const photos = [
    ["22222222-2222-4222-8222-222222222201", users[0].id, "Four O'Clock Landing", "Concrete steps in an old apartment block just as the sun cleared the neighbouring roof.", "/seed-images/shadows-stairwell.jpg", "3/4", "Shadows & Light", "Alfama, Lisbon", "2026-10-14", "I heard footsteps stop one flight above me and looked up to see the geometry of the railing split the wall in half.", "To me this frame holds the hesitation before knocking on a door you haven't visited in years—neither arriving nor leaving.", true, true, hoursAgo(72)],
    ["22222222-2222-4222-8222-222222222202", users[1].id, "Through Steamed Glass", "Waiting out a November downpour inside a corner bakery after closing time.", "/seed-images/street-rain-window.jpg", "4/5", "Street Photography", "Clerkenwell, London", "2026-11-02", "The condensation softened every hard edge of the street until the amber lamp looked like a watercolour.", "Being indoors while someone else walks through the storm reminded me how thin the pane between solitude and connection really is.", false, true, hoursAgo(60)],
    ["22222222-2222-4222-8222-222222222203", users[2].id, "The Unfinished Page", "Sunday kitchen table at 7:40 AM, five minutes after someone stepped away to answer a phone call.", "/seed-images/everyday-morning-table.jpg", "4/3", "Everyday Moments", "Sakyo Ward, Kyoto", "2026-10-28", "The shadow of the ceramic cup stretched almost to the edge of the open book, marking time faster than a clock.", "It was the last morning in this house before packing boxes. Everything ordinary suddenly felt ceremonial.", true, true, hoursAgo(48)],
    ["22222222-2222-4222-8222-222222222204", users[3].id, "Silence Above the Waterline", "First mist rising off an alpine lake before the wind woke up.", "/seed-images/nature-misty-pine.jpg", "3/4", "Nature", "Hallstatt, Austria", "2026-09-19", "The fog erased the opposite mountain completely, leaving only one pine floating in pale grey air.", "When context disappears, you stop comparing yourself to the horizon and simply stand where you are rooted.", false, false, hoursAgo(42)],
    ["22222222-2222-4222-8222-222222222205", users[3].id, "Concrete Meridian", "Museum courtyard mid-afternoon when the crowds had moved indoors.", "/seed-images/architecture-courtyard.jpg", "1/1", "Architecture", "Basel, Switzerland", "2026-10-05", "One narrow ribbon of sun found the stone bench just as I lowered my camera.", "Built geometry feels cold until light treats it like a sundial—suddenly stone has a pulse.", true, false, hoursAgo(36)],
    ["22222222-2222-4222-8222-222222222206", users[0].id, "After the Harvest", "My grandmother resting her hands on the kitchen linen after sorting dried chamomile.", "/seed-images/people-sunlit-hands.jpg", "4/5", "People", "Alentejo, Portugal", "2026-08-22", "She didn't notice the camera—she was listening to the radio from the next room while the afternoon sun warmed her knuckles.", "Hands keep every story the voice forgets to tell.", false, false, hoursAgo(30)],
    ["22222222-2222-4222-8222-222222222207", users[2].id, "Breath on Plaster", "An open guest-room window at 3 PM in late summer.", "/seed-images/abstract-linen-shadow.jpg", "3/2", "Abstract", "Naoshima, Japan", "2026-09-09", "A warm breeze lifted the curtain for half a second and painted the wall with fig-leaf shadows.", "A photograph of wind—the only thing you cannot actually see, only notice by what it moves.", false, false, hoursAgo(22)],
    ["22222222-2222-4222-8222-222222222208", users[1].id, "Km 47, Heading South", "Shot blind from a commuter train seat without pressing the viewfinder to my eye.", "/seed-images/random-dusk-train.jpg", "16/10", "Random Captures", "Between Taipei & Hsinchu", "2026-11-11", "A single warm kitchen light flickered behind the power lines and made me wonder whose dinner I had just passed at 90 km/h.", "We spend so much of life passing illuminated windows we will never step inside.", true, false, hoursAgo(15)],
    ["22222222-2222-4222-8222-222222222209", users[1].id, "Ochre Wall & Olive Shade", "Left outside a shuttered tailor shop during siesta.", "/seed-images/street-bicycle-wall.jpg", "1/1", "Street Photography", "Girona, Spain", "2026-10-18", "The shadow of the olive branch looked like ink brushed onto sun-baked plaster.", "A small pause in a loud afternoon.", false, false, hoursAgo(10)],
    ["22222222-2222-4222-8222-222222222210", users[0].id, "Waiting Room for One", "Empty studio corner before the movers arrived.", "/seed-images/shadows-empty-chair.jpg", "3/4", "Shadows & Light", "Porto, Portugal", "2026-11-20", "The blinds turned an ordinary wooden chair into a quiet stage set.", "Emptiness isn't absence—it is space holding its breath for whatever happens next.", false, false, hoursAgo(5)],
  ];

  for (const p of photos) {
    await pool.query(
      `INSERT INTO beyond_the_frame.photographs (
        id, user_id, title, description, image_url, aspect_ratio, category,
        location, date_captured, capture_prompt, personal_meaning, meaning_revealed,
        visibility, is_featured, moderation_status, likes_count, interpretations_count, saves_count,
        created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'public', $13, 'approved', 0, 0, 0, $14, $14)
      ON CONFLICT DO NOTHING`,
      p
    );
  }
}
