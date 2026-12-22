// A flat C interface to RocketSim (Rust, 0.4) for JavaScript. States cross as arrays of doubles in
// RocketSim's own frame and units (uu); src/boost/sim/rocketsim.ts mirrors them into the game's frame.
#![allow(static_mut_refs, clippy::missing_safety_doc)]
use fastrand::Rng;
use rocketsim::{
    ActivationState, Arena, ArenaConfig, ArenaEvent, BallState, BoostPadState, CarBodyConfig, CarControls, CarHidden, CarState, GameMode, Mat3A,
    MutatorConfig, Team, Vec3A, consts::TICK_TIME, init_from_mem,
};

struct Sim {
    arena: Arena,
    mode: GameMode,
    /// each car's team and hitbox class (to make it again when the mode's arena changes)
    cars: Vec<(Team, usize)>,
    /// each car's latest tick touching the ball, and where on it (-1: never)
    hit: Vec<(f64, Vec3A)>,
    /// (hitter, victim, demo) per bump since they were last asked for
    events: Vec<f64>,
    bounce: f32,
    /// the same arena with only a ball in it, for looking ahead
    ahead: Option<Arena>,
}
static mut SIM: Option<Sim> = None;
fn sim() -> &'static mut Sim {
    unsafe { SIM.as_mut().expect("rs_create first") }
}

const PRESETS: [CarBodyConfig; 6] =
    [CarBodyConfig::OCTANE, CarBodyConfig::DOMINUS, CarBodyConfig::PLANK, CarBodyConfig::BREAKOUT, CarBodyConfig::HYBRID, CarBodyConfig::MERC];

fn make(mode: GameMode) -> Arena {
    Arena::new_with_config(ArenaConfig::new(mode).with_rng_seed(1))
}

struct Out(*mut f64);
impl Out {
    fn f(&mut self, v: f64) {
        unsafe {
            *self.0 = v;
            self.0 = self.0.add(1);
        }
    }
    fn s(&mut self, v: f32) {
        self.f(f64::from(v));
    }
    fn b(&mut self, v: bool) {
        self.f(if v { 1.0 } else { 0.0 });
    }
    fn v(&mut self, v: Vec3A) {
        self.s(v.x);
        self.s(v.y);
        self.s(v.z);
    }
}
struct In(*const f64);
impl In {
    fn f(&mut self) -> f64 {
        unsafe {
            let v = *self.0;
            self.0 = self.0.add(1);
            v
        }
    }
    fn s(&mut self) -> f32 {
        self.f() as f32
    }
    fn b(&mut self) -> bool {
        self.f() != 0.0
    }
    fn v(&mut self) -> Vec3A {
        let (x, y, z) = (self.s(), self.s(), self.s());
        Vec3A::new(x, y, z)
    }
}
fn tick_out(t: Option<u64>) -> f64 {
    t.map_or(-1.0, |t| t as f64)
}
fn tick_in(t: f64) -> Option<u64> {
    (t >= 0.0).then_some(t as u64)
}

#[unsafe(no_mangle)]
pub extern "C" fn rs_malloc(n: usize) -> *mut u8 {
    unsafe { std::alloc::alloc_zeroed(std::alloc::Layout::from_size_align_unchecked(n.max(8), 16)) }
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn rs_free(p: *mut u8, n: usize) {
    unsafe { std::alloc::dealloc(p, std::alloc::Layout::from_size_align_unchecked(n.max(8), 16)) }
}

/// mesh files packed as [int32 length][bytes]... count times
#[unsafe(no_mangle)]
pub unsafe extern "C" fn rs_init(data: *const u8, count: i32) -> i32 {
    let mut p = data;
    let mut files: Vec<&[u8]> = Vec::new();
    for _ in 0..count {
        unsafe {
            let n = p.cast::<i32>().read_unaligned() as usize;
            p = p.add(4);
            files.push(std::slice::from_raw_parts(p, n));
            p = p.add(n);
        }
    }
    let n = files.len() as i32;
    match init_from_mem([(GameMode::Soccar, files)], true) {
        Ok(()) => n,
        Err(_) => -1,
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn rs_create() {
    let s = Sim { arena: make(GameMode::Soccar), mode: GameMode::Soccar, cars: Vec::new(), hit: Vec::new(), events: Vec::new(), bounce: 0.6, ahead: None };
    unsafe { SIM = Some(s) };
}

/// 0 soccar, 1 heatseeker (its own ball, 100 boost that never runs out). The cars come across as they are.
#[unsafe(no_mangle)]
pub extern "C" fn rs_set_mode(mode: i32) {
    let s = sim();
    let mode = if mode == 1 { GameMode::Heatseeker } else { GameMode::Soccar };
    if mode != s.mode {
        let mut next = make(mode);
        next.set_ball_state(*s.arena.get_ball_state());
        for (i, &(team, preset)) in s.cars.iter().enumerate() {
            next.add_car(team, PRESETS[preset]);
            next.restore_car(i, *s.arena.get_car_state(i), &s.arena.car_hidden(i));
        }
        s.arena = next;
        s.mode = mode;
    }
    s.arena.set_mutator_config(MutatorConfig::new(mode));
    s.arena.set_ball_restitution(0.6);
    s.bounce = 0.6;
    s.ahead = None;
}

/// mutators on top of the mode's own (after rs_set_mode): gravity (a scale), the ball's bounce off the
/// arena (0.6), its top speed (6000) and the extra a car's hit gives it (a scale)
#[unsafe(no_mangle)]
pub extern "C" fn rs_set_mutators(gravity: f64, bounce: f64, max_speed: f64, hit_scale: f64) {
    let s = sim();
    let mut m = *s.arena.mutator_config();
    m.gravity = MutatorConfig::new(s.mode).gravity * gravity as f32;
    m.ball_max_speed = max_speed as f32;
    m.ball_hit_extra_force_scale = hit_scale as f32;
    s.arena.set_mutator_config(m);
    s.bounce = bounce as f32;
    s.arena.set_ball_restitution(s.bounce);
    s.ahead = None;
}

/// preset: the hitbox class, 0 octane, 1 dominus, 2 plank, 3 breakout, 4 hybrid, 5 merc
#[unsafe(no_mangle)]
pub extern "C" fn rs_add_car(team: i32, preset: i32) -> i32 {
    let s = sim();
    let team = if team == 0 { Team::Blue } else { Team::Orange };
    let preset = if (0..6).contains(&preset) { preset as usize } else { 0 };
    let i = s.arena.add_car(team, PRESETS[preset]);
    s.cars.push((team, preset));
    s.hit.push((-1.0, Vec3A::ZERO));
    i as i32
}

#[unsafe(no_mangle)]
pub extern "C" fn rs_clear_cars() {
    let s = sim();
    s.arena.remove_cars();
    s.arena.clear_persistent_manifolds();
    s.cars.clear();
    s.hit.clear();
}

/// forget old contacts (after everything has been put somewhere else)
#[unsafe(no_mangle)]
pub extern "C" fn rs_fresh_contacts() {
    sim().arena.clear_persistent_manifolds();
}

#[unsafe(no_mangle)]
pub extern "C" fn rs_set_boost(id: i32, boost: f64) {
    sim().arena.set_car_boost(id as usize, boost as f32);
}

#[unsafe(no_mangle)]
pub extern "C" fn rs_controls(id: i32, throttle: f32, steer: f32, pitch: f32, yaw: f32, roll: f32, jump: i32, boost: i32, handbrake: i32) {
    let s = sim();
    if (id as usize) < s.cars.len() {
        s.arena.set_car_controls(
            id as usize,
            CarControls { throttle, steer, pitch, yaw, roll, jump: jump != 0, boost: boost != 0, handbrake: handbrake != 0 },
        );
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn rs_step(n: i32) {
    let s = sim();
    for _ in 0..n {
        let tick = s.arena.tick_count() as f64;
        // (the dice, which only pick respawn spots, thrown by the clock: a guest's come up as the host's)
        s.arena.rng = Rng::with_seed(s.arena.tick_count());
        for e in s.arena.step_tick() {
            match e {
                ArenaEvent::CarHitBall(h) => s.hit[h.car_idx] = (tick, h.contact_point),
                ArenaEvent::CarHitCar(h) => {
                    s.events.extend([h.bumper_car_idx as f64, h.victim_car_idx as f64, if h.is_demo { 1.0 } else { 0.0 }]);
                }
                _ => {}
            }
        }
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn rs_tick() -> f64 {
    sim().arena.tick_count() as f64
}
#[unsafe(no_mangle)]
pub extern "C" fn rs_set_tick(t: f64) {
    sim().arena.set_tick_count(t as u64);
}

/// 98 doubles, see the JS side for the layout
#[unsafe(no_mangle)]
pub unsafe extern "C" fn rs_get_car(id: i32, out: *mut f64) {
    let sm = sim();
    let i = id as usize;
    if i >= sm.cars.len() {
        return;
    }
    let s = *sm.arena.get_car_state(i);
    let h = sm.arena.car_hidden(i);
    let mut o = Out(out);
    o.v(s.phys.pos);
    o.v(s.phys.vel);
    o.v(s.phys.ang_vel);
    o.v(s.phys.rot_mat.x_axis);
    o.v(s.phys.rot_mat.y_axis);
    o.v(s.phys.rot_mat.z_axis);
    o.b(s.is_on_ground());
    for k in h.wheel_kind {
        o.f(f64::from(k));
    }
    o.b(s.has_jumped);
    o.b(s.has_double_jumped);
    o.b(s.has_flipped);
    o.v(s.flip_rel_torque);
    o.s(s.jump_time());
    o.s(s.flip_time);
    o.b(s.is_flipping);
    o.b(s.is_jumping);
    o.s(s.air_time);
    o.s(s.air_time_since_jump);
    o.s(s.boost);
    o.s(s.time_since_boosted);
    o.b(s.is_boosting);
    o.s(s.boosting_time);
    o.b(s.is_supersonic);
    o.s(s.supersonic_grace_timer);
    o.s(s.handbrake_val);
    o.b(s.is_auto_flipping);
    o.s(s.auto_flip_timer);
    o.s(s.auto_flip_torque_scale);
    let n = s.world_contact_normal();
    o.b(n.is_some());
    o.v(n.unwrap_or(Vec3A::ZERO));
    o.f(s.bump_cooldown_victim.map_or(-1.0, |v| v as f64));
    o.s(s.bump_cooldown_timer);
    o.b(s.is_demoed);
    o.s(s.demo_respawn_timer);
    let hit = sm.hit[i];
    o.b(hit.0 >= 0.0);
    o.v(hit.1);
    for _ in 0..6 {
        o.f(0.0);
    }
    o.f(hit.0);
    o.f(tick_out(s.last_extra_hit_tick));
    for v in s.prev_controls().to_floats() {
        o.s(v);
    }
    // what RocketSim keeps out of sight
    o.b(s.jump_hold_broken);
    o.s(h.jump_elapsed);
    o.s(h.jump_inactive);
    o.b(h.jump_blocked);
    o.b(h.jump_cached_ground);
    o.b(h.flip_clock_started);
    o.b(h.sticky_gate_prev);
    o.f(f64::from(h.world_wheels_prev));
    o.s(h.boost_amount);
    for n in h.wheel_normal {
        o.v(n);
    }
    o.b(h.world_normal_last.is_some());
    o.v(h.world_normal_last.unwrap_or(Vec3A::ZERO));
}

fn read_car(sm: &Sim, i: usize, src: *const f64) -> (CarState, CarHidden, (f64, Vec3A)) {
    let mut s = *sm.arena.get_car_state(i);
    let mut h = CarHidden::default();
    let mut r = In(src);
    s.phys.pos = r.v();
    s.phys.vel = r.v();
    s.phys.ang_vel = r.v();
    let (f, ri, u) = (r.v(), r.v(), r.v());
    s.phys.rot_mat = Mat3A::from_cols(f, ri, u);
    let ground = r.b();
    for k in &mut h.wheel_kind {
        *k = r.f() as u8;
    }
    s.set_contact_flags(ground, h.wheel_kind.map(|k| k != 0));
    s.has_jumped = r.b();
    s.has_double_jumped = r.b();
    s.has_flipped = r.b();
    s.flip_rel_torque = r.v();
    s.jump_ticks = (r.s() / TICK_TIME).round() as u32;
    s.flip_time = r.s();
    s.is_flipping = r.b();
    s.is_jumping = r.b();
    s.air_time = r.s();
    s.air_time_since_jump = r.s();
    s.boost = r.s();
    s.time_since_boosted = r.s();
    s.is_boosting = r.b();
    s.boosting_time = r.s();
    s.is_supersonic = r.b();
    s.supersonic_grace_timer = r.s();
    s.handbrake_val = r.s();
    s.is_auto_flipping = r.b();
    s.auto_flip_timer = r.s();
    s.auto_flip_torque_scale = r.s();
    let has_n = r.b();
    let n = r.v();
    s.set_world_contact_normal(has_n.then_some(n));
    let v = r.f();
    s.bump_cooldown_victim = (v >= 0.0).then_some(v as usize);
    s.bump_cooldown_timer = r.s();
    s.is_demoed = r.b();
    s.demo_respawn_timer = r.s();
    r.f();
    let at = r.v();
    for _ in 0..6 {
        r.f();
    }
    let hit = r.f();
    s.last_extra_hit_tick = tick_in(r.f());
    s.set_prev_controls(CarControls {
        throttle: r.s(),
        steer: r.s(),
        pitch: r.s(),
        yaw: r.s(),
        roll: r.s(),
        jump: r.b(),
        boost: r.b(),
        handbrake: r.b(),
    });
    s.jump_hold_broken = r.b();
    h.jump_elapsed = r.s();
    h.jump_inactive = r.s();
    h.jump_blocked = r.b();
    h.jump_cached_ground = r.b();
    h.flip_clock_started = r.b();
    h.sticky_gate_prev = r.b();
    h.world_wheels_prev = r.f() as u8;
    h.boost_amount = r.s();
    for n in &mut h.wheel_normal {
        *n = r.v();
    }
    let has = r.b();
    let n = r.v();
    h.world_normal_last = has.then_some(n);
    (s, h, (hit, at))
}

/// the car as rs_get_car wrote it, exactly
#[unsafe(no_mangle)]
pub unsafe extern "C" fn rs_set_car(id: i32, src: *const f64) {
    let sm = sim();
    let i = id as usize;
    if i >= sm.cars.len() {
        return;
    }
    let (s, h, hit) = read_car(sm, i, src);
    sm.arena.restore_car(i, s, &h);
    sm.hit[i] = hit;
}

/// 23 doubles: pos, vel, spin, rotation (forward, right, up), heatseeker's (target goal's y sign, target
/// speed, time since the last speed-up), asleep (0 awake, 1 asleep, 2 about to), how long it's been slow
#[unsafe(no_mangle)]
pub unsafe extern "C" fn rs_get_ball(out: *mut f64) {
    let s = *sim().arena.get_ball_state();
    let mut o = Out(out);
    o.v(s.phys.pos);
    o.v(s.phys.vel);
    o.v(s.phys.ang_vel);
    o.v(s.phys.rot_mat.x_axis);
    o.v(s.phys.rot_mat.y_axis);
    o.v(s.phys.rot_mat.z_axis);
    o.f(f64::from(s.hs_info.y_target_dir));
    o.s(s.hs_info.cur_target_speed);
    o.s(s.hs_info.time_since_hit);
    o.f(match s.activation_state {
        ActivationState::Sleeping => 1.0,
        ActivationState::WantsDeactivation => 2.0,
        _ => 0.0,
    });
    o.s(s.deactivation_time);
}

fn read_ball(mut s: BallState, src: *const f64) -> BallState {
    let mut r = In(src);
    s.phys.pos = r.v();
    s.phys.vel = r.v();
    s.phys.ang_vel = r.v();
    let (f, ri, u) = (r.v(), r.v(), r.v());
    s.phys.rot_mat = Mat3A::from_cols(f, ri, u);
    s.hs_info.y_target_dir = r.f() as i8;
    s.hs_info.cur_target_speed = r.s();
    s.hs_info.time_since_hit = r.s();
    s.activation_state = match r.f() as i32 {
        1 => ActivationState::Sleeping,
        2 => ActivationState::WantsDeactivation,
        _ => ActivationState::Active,
    };
    s.deactivation_time = r.s();
    s
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn rs_set_ball(src: *const f64) {
    let a = &mut sim().arena;
    let s = read_ball(*a.get_ball_state(), src);
    a.set_ball_state(s);
}

/// the ball's way from here if nobody touches it: buf holds its state as rs_get_ball writes it; every
/// `every` ticks (up to n) its place goes into buf (three doubles each, the start first). Returns how many;
/// it stops early once the ball is in a goal, and then the count is negative.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn rs_ahead(buf: *mut f64, n: i32, every: i32) -> i32 {
    let s = sim();
    let bounce = s.bounce;
    let mutators = *s.arena.mutator_config();
    let mode = s.mode;
    let a = s.ahead.get_or_insert_with(|| {
        let mut a = make(mode);
        a.set_mutator_config(mutators);
        a.set_ball_restitution(bounce);
        a
    });
    let mut st = read_ball(BallState::DEFAULT, buf);
    st.wake();
    a.set_ball_state(st);
    a.clear_persistent_manifolds();
    let mut o = Out(buf);
    o.v(st.phys.pos);
    let mut count = 1;
    for k in 1..=n {
        a.step_tick();
        if k % every == 0 {
            o.v(a.get_ball_state().phys.pos);
            count += 1;
        }
        if a.is_ball_scored() {
            if k % every != 0 {
                o.v(a.get_ball_state().phys.pos);
                count += 1;
            }
            return -count;
        }
    }
    count
}

#[unsafe(no_mangle)]
pub extern "C" fn rs_pad_count() -> i32 {
    sim().arena.num_boost_pads() as i32
}
/// x, y, z, big
#[unsafe(no_mangle)]
pub unsafe extern "C" fn rs_pad_info(k: i32, out: *mut f64) {
    let c = sim().arena.get_boost_pad_config(k as usize);
    let mut o = Out(out);
    o.v(c.pos);
    o.b(c.is_big);
}
/// per pad: live, seconds until it's back, spare
#[unsafe(no_mangle)]
pub unsafe extern "C" fn rs_get_pads(out: *mut f64) {
    let a = &sim().arena;
    let mut o = Out(out);
    for k in 0..a.num_boost_pads() {
        let s = a.get_boost_pad_state(k);
        o.b(s.is_active());
        o.s(s.cooldown);
        o.f(0.0);
    }
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn rs_set_pads(src: *const f64) {
    let a = &mut sim().arena;
    let mut r = In(src);
    for k in 0..a.num_boost_pads() {
        let live = r.b();
        let cooldown = r.s();
        r.f();
        a.set_boost_pad_state(k, BoostPadState { cooldown: if live { 0.0 } else { cooldown }, ..BoostPadState::DEFAULT });
    }
}

/// bumps since the last call: (hitter, victim, demo) triples; returns how many doubles were written
#[unsafe(no_mangle)]
pub unsafe extern "C" fn rs_events(out: *mut f64, max: i32) -> i32 {
    let e = &mut sim().events;
    let n = e.len().min(max as usize);
    let mut o = Out(out);
    for v in &e[..n] {
        o.f(*v);
    }
    e.clear();
    n as i32
}
