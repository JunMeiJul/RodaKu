-- RodaKu: skema database (sudah diterapkan ke project Supabase "rodaku" lewat migrasi
-- rodaku_app_schema_v1 dan rodaku_fk_indexes). File ini hanya salinan untuk referensi / membuat ulang di project lain.
-- Semua tabel berawalan rk_ dan hanya bisa diakses pemiliknya (Row Level Security). Uang = rupiah utuh. Odometer dalam km.

create table public.rk_vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null default 'mobil' check (kind in ('mobil','motor')),
  name text not null check (length(btrim(name)) between 1 and 80),
  plate text check (plate is null or length(btrim(plate)) between 1 and 20),
  odometer_start numeric(10,1) not null default 0 check (odometer_start >= 0),
  tax_due_on date,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index rk_vehicles_user_idx on public.rk_vehicles (user_id);
create unique index rk_vehicles_plate_uq on public.rk_vehicles (user_id, upper(btrim(plate))) where plate is not null;

create table public.rk_fuel_prices (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fuel_type text not null check (length(btrim(fuel_type)) between 1 and 40),
  price integer not null check (price > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, fuel_type)
);

create table public.rk_refuellings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  vehicle_id uuid not null,
  occurred_on date not null,
  odometer numeric(10,1) not null check (odometer >= 0),
  fuel_type text not null check (length(btrim(fuel_type)) between 1 and 40),
  liters numeric(8,3) not null check (liters > 0),
  price_per_liter integer not null check (price_per_liter > 0),   -- harga saat isi; tidak ikut berubah kalau harga di Pengaturan diubah
  total bigint not null check (total >= 0),
  full_tank boolean not null default true,
  missed_previous boolean not null default false,
  note text check (note is null or length(note) <= 200),
  created_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.rk_vehicles (id, user_id) on delete cascade   -- baris anak harus milik pemilik kendaraan yang sama
);
create index rk_refuellings_vehicle_idx on public.rk_refuellings (vehicle_id, occurred_on desc);
create index rk_refuellings_user_idx on public.rk_refuellings (user_id);
create index rk_refuellings_fk_idx on public.rk_refuellings (vehicle_id, user_id);

create table public.rk_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  vehicle_id uuid not null,
  occurred_on date not null,
  kind text not null check (kind in ('tol','parkir','pajak','asuransi','denda','lainnya')),
  amount bigint not null check (amount >= 0),
  odometer numeric(10,1) check (odometer is null or odometer >= 0),
  note text check (note is null or length(note) <= 200),
  created_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.rk_vehicles (id, user_id) on delete cascade
);
create index rk_expenses_vehicle_idx on public.rk_expenses (vehicle_id, occurred_on desc);
create index rk_expenses_user_idx on public.rk_expenses (user_id);
create index rk_expenses_fk_idx on public.rk_expenses (vehicle_id, user_id);

create table public.rk_services (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  vehicle_id uuid not null,
  occurred_on date not null,
  kind text not null check (length(btrim(kind)) between 1 and 60),
  cost bigint not null check (cost >= 0),
  odometer numeric(10,1) not null check (odometer >= 0),
  note text check (note is null or length(note) <= 200),
  created_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.rk_vehicles (id, user_id) on delete cascade
);
create index rk_services_vehicle_idx on public.rk_services (vehicle_id, occurred_on desc);
create index rk_services_user_idx on public.rk_services (user_id);
create index rk_services_fk_idx on public.rk_services (vehicle_id, user_id);

create table public.rk_incomes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  vehicle_id uuid not null,
  occurred_on date not null,
  kind text not null check (kind in ('ongkos','sewa','kirim','lainnya')),
  amount bigint not null check (amount >= 0),
  odometer numeric(10,1) check (odometer is null or odometer >= 0),
  note text check (note is null or length(note) <= 200),
  created_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.rk_vehicles (id, user_id) on delete cascade
);
create index rk_incomes_vehicle_idx on public.rk_incomes (vehicle_id, occurred_on desc);
create index rk_incomes_user_idx on public.rk_incomes (user_id);
create index rk_incomes_fk_idx on public.rk_incomes (vehicle_id, user_id);

create table public.rk_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  vehicle_id uuid not null,
  title text not null check (length(btrim(title)) between 1 and 80),
  kind text not null default 'lainnya' check (length(btrim(kind)) between 1 and 40),
  trigger text not null check (trigger in ('jarak','tanggal','keduanya')),
  due_odometer numeric(10,1) check (due_odometer is null or due_odometer >= 0),
  due_on date,
  repeat_km numeric(10,1) check (repeat_km is null or repeat_km > 0),
  repeat_months smallint check (repeat_months is null or repeat_months between 1 and 120),
  remind_before_km numeric(10,1) not null default 500 check (remind_before_km >= 0),
  remind_before_days smallint not null default 14 check (remind_before_days >= 0),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.rk_vehicles (id, user_id) on delete cascade,
  constraint rk_reminders_trigger_ok check (
    (trigger = 'jarak' and due_odometer is not null) or
    (trigger = 'tanggal' and due_on is not null) or
    (trigger = 'keduanya' and due_odometer is not null and due_on is not null))
);
create index rk_reminders_vehicle_idx on public.rk_reminders (vehicle_id);
create index rk_reminders_user_idx on public.rk_reminders (user_id) where done_at is null;
create index rk_reminders_fk_idx on public.rk_reminders (vehicle_id, user_id);

-- Maksimal 5 kendaraan aktif per akun (dikunci per pengguna agar dua permintaan bersamaan tidak lolos keduanya).
create or replace function public.rk_enforce_vehicle_limit() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if new.archived = false then
    perform pg_advisory_xact_lock(hashtext(new.user_id::text));
    if (select count(*) from public.rk_vehicles
        where user_id = new.user_id and archived = false and id <> new.id) >= 5 then
      raise exception 'Batas 5 kendaraan aktif tercapai. Arsipkan satu kendaraan dulu.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger rk_vehicles_limit before insert or update of archived on public.rk_vehicles
  for each row execute function public.rk_enforce_vehicle_limit();

-- Row Level Security: hanya pemilik, hanya pengguna yang sudah masuk. Izin tabel diberikan eksplisit
-- (tabel baru tidak lagi otomatis terbuka ke Data API).
do $$
declare t text;
begin
  foreach t in array array['rk_vehicles','rk_fuel_prices','rk_refuellings','rk_expenses','rk_services','rk_incomes','rk_reminders']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%s owner all" on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t, t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Sinkron langsung (Supabase Realtime): migrasi rodaku_enable_realtime
alter publication supabase_realtime add table
  public.rk_vehicles, public.rk_fuel_prices, public.rk_refuellings, public.rk_expenses,
  public.rk_services, public.rk_incomes, public.rk_reminders;
