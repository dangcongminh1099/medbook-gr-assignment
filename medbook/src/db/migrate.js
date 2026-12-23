const { pool } = require("./pool");

async function migrate() {
  await pool.query(`
    create table if not exists patients (
      id serial primary key,
      name varchar(150) not null,
      phone varchar(30) not null
    );

    create table if not exists users (
      id serial primary key,
      name varchar(150) not null,
      email varchar(150) unique not null,
      demo_password varchar(80) not null default 'demo123',
      role varchar(20) not null check (role in ('patient', 'staff')),
      patient_id integer references patients(id)
    );

    alter table users add column if not exists demo_password varchar(80) not null default 'demo123';

    create table if not exists specializations (
      id serial primary key,
      name varchar(120) unique not null
    );

    create table if not exists doctors (
      id serial primary key,
      name varchar(150) not null,
      title varchar(150) not null,
      room varchar(50) not null,
      specialization_id integer not null references specializations(id)
    );

    create table if not exists slots (
      id serial primary key,
      doctor_id integer not null references doctors(id),
      date date not null,
      start_time time not null,
      end_time time not null,
      status varchar(20) not null default 'available' check (status in ('available', 'booked'))
    );

    create table if not exists appointments (
      id serial primary key,
      patient_id integer not null references patients(id),
      slot_id integer not null references slots(id),
      status varchar(20) not null default 'booked' check (status in ('booked', 'confirmed', 'cancelled')),
      type varchar(20) not null default 'in_person' check (type in ('in_person', 'online')),
      created_at timestamptz not null default now()
    );

    create unique index if not exists one_active_appointment_per_slot
      on appointments(slot_id)
      where status in ('booked', 'confirmed');

    alter table slots drop constraint if exists slots_status_check;
    alter table slots add constraint slots_status_check
      check (status in ('available', 'booked', 'offered'));

    create table if not exists waiting_list_entries (
      id serial primary key,
      patient_id integer not null references patients(id),
      specialty varchar(120) not null,
      doctor_id integer references doctors(id),
      desired_date date not null,
      visit_type varchar(20) check (visit_type in ('in_person', 'online')),
      priority varchar(20) not null default 'normal' check (priority in ('urgent', 'priority', 'normal')),
      status varchar(20) not null default 'waiting' check (status in ('waiting', 'offered', 'booked', 'cancelled')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );

    create unique index if not exists one_active_waiting_per_patient_day
      on waiting_list_entries(patient_id, desired_date)
      where status in ('waiting', 'offered');

    create table if not exists waiting_list_offers (
      id serial primary key,
      entry_id integer not null references waiting_list_entries(id),
      slot_id integer not null references slots(id),
      patient_id integer not null references patients(id),
      attempt_no integer not null default 1,
      status varchar(20) not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'expired', 'cancelled')),
      expires_at timestamptz not null,
      created_at timestamptz not null default now(),
      responded_at timestamptz
    );

    create unique index if not exists one_pending_offer_per_slot
      on waiting_list_offers(slot_id)
      where status = 'pending';

  `);
}

if (require.main === module) {
  migrate()
    .then(() => pool.end())
    .catch((error) => {
      console.error(error);
      pool.end().finally(() => process.exit(1));
    });
}

module.exports = { migrate };
