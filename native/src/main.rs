#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
use std::io::{self, BufRead};
use std::time::{Duration, Instant};
use tao::{
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder},
    window::{Window, WindowBuilder},
};
use wry::WebViewBuilder;

extern "C" {
    #[cfg(target_os = "macos")]
    fn show_overlay(handle: *mut std::ffi::c_void);
    fn editor_rect(pid: i32, bounds: *mut f64, tracking: i32) -> i32;
    fn primary_down() -> i32;
    fn pointer_xy(point: *mut f64);
}

enum Message {
    Quit,
    Action(String),
    Web(String),
}

fn position(window: &Window, [x, y, width, height]: [f64; 4], resize: bool) {
    #[cfg(target_os = "macos")]
    {
        if resize {
            window.set_inner_size(tao::dpi::LogicalSize::new(width, height));
        }
        window.set_outer_position(tao::dpi::LogicalPosition::new(x, y));
    }
    #[cfg(target_os = "windows")]
    {
        window.set_outer_position(tao::dpi::PhysicalPosition::new(x as i32, y as i32));
        if resize {
            window.set_inner_size(tao::dpi::PhysicalSize::new(width as u32, height as u32));
        }
    }
}

fn hit_test(rect: [f64; 4], boxes: &[[f64; 4]], scale: f64) -> bool {
    let mut point = [0.; 2];
    // Both native implementations write exactly two screen coordinates.
    unsafe { pointer_xy(point.as_mut_ptr()) };
    let x = (point[0] - rect[0]) / scale;
    let y = (point[1] - rect[1]) / scale;
    boxes
        .iter()
        .any(|b| x >= b[0] && x < b[2] && y >= b[1] && y < b[3])
}

const FRAME: Duration = Duration::from_millis(16);
const IDLE: Duration = Duration::from_millis(160);
const HIDDEN: Duration = Duration::from_millis(400);

struct Tracking {
    fast_until: Instant,
    pressed: bool,
}

impl Tracking {
    fn update(&mut self, now: Instant, down: bool, moved: bool) -> Duration {
        // A short burst catches the start of a drag. Only actual window motion
        // extends it, so selecting text does not keep the fast loop running.
        if moved || (down && !self.pressed) {
            self.fast_until = now + Duration::from_millis(96);
        }
        self.pressed = down;
        if now < self.fast_until {
            FRAME
        } else {
            IDLE
        }
    }
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let pid: i32 = std::env::args()
        .nth(1)
        .ok_or("missing editor pid")?
        .parse()?;
    let event_loop = EventLoopBuilder::<Message>::with_user_event().build();
    #[cfg(target_os = "macos")]
    let mut event_loop = event_loop;
    #[cfg(target_os = "macos")]
    {
        use tao::platform::macos::{ActivationPolicy, EventLoopExtMacOS};
        event_loop.set_activation_policy(ActivationPolicy::Prohibited);
        event_loop.set_activate_ignoring_other_apps(false);
    }
    let builder = WindowBuilder::new()
        .with_title("pixel-pet")
        .with_decorations(false)
        .with_transparent(true)
        .with_always_on_top(true)
        .with_focused(false)
        .with_focusable(false)
        .with_visible(false);
    #[cfg(target_os = "windows")]
    let builder = {
        use tao::platform::windows::WindowBuilderExtWindows;
        builder.with_skip_taskbar(true)
    };
    let window = builder.build(&event_loop)?;
    window.set_ignore_cursor_events(true)?;
    let web_proxy = event_loop.create_proxy();
    let view = WebViewBuilder::new()
        .with_transparent(true)
        .with_focused(false)
        .with_accept_first_mouse(true)
        .with_ipc_handler(move |request| {
            let _ = web_proxy.send_event(Message::Web(request.into_body()));
        })
        .with_html(include_str!("../../dist/pet.html"))
        .build(&window)?;
    let proxy = event_loop.create_proxy();
    std::thread::spawn(move || {
        for line in io::stdin().lock().lines().map_while(Result::ok) {
            if proxy.send_event(Message::Action(line)).is_err() {
                return;
            }
        }
        let _ = proxy.send_event(Message::Quit);
    });
    let invoke = move |action: &str| {
        let argument = serde_json::to_string(action).unwrap();
        let _ = view.evaluate_script(&format!("window.pixelPet?.({argument})"));
    };
    let mut ready = false;
    let mut species = String::from("cat");
    let mut rect = [0.; 4];
    let mut visible = false;
    let mut boxes = Vec::new();
    let mut dragging = false;
    let mut interactive = false;
    let mut next_check = Instant::now();
    let mut next_pointer = next_check;
    let mut tracking = Tracking {
        fast_until: next_check,
        pressed: false,
    };
    let mut refresh_editor = next_check;
    event_loop.run(move |event, _, flow| {
        match event {
            Event::UserEvent(Message::Quit)
            | Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => {
                *flow = ControlFlow::Exit;
                return;
            }
            Event::UserEvent(Message::Web(data)) => {
                if data == r#""ready""# {
                    ready = true;
                    println!("ready");
                    next_check = Instant::now();
                } else if let Ok(mut state) = serde_json::from_str::<serde_json::Value>(&data) {
                    if let Some(event) = state.get("editor") {
                        match event.as_str() {
                            Some("editing") => println!("editing"),
                            Some("cancelled") => println!("cancelled"),
                            Some("save") => println!("save:{}", state["platforms"]),
                            _ => {}
                        }
                        return;
                    }
                    if boxes.is_empty() {
                        println!("mounted");
                    }
                    dragging = state["dragging"].as_bool().unwrap_or(false);
                    boxes = serde_json::from_value::<Vec<[f64; 4]>>(state["boxes"].take())
                        .unwrap_or_default();
                }
            }
            Event::UserEvent(Message::Action(action)) => match action.as_str() {
                "mark" if visible => {
                    let mut point = [0.; 2];
                    unsafe { pointer_xy(point.as_mut_ptr()) };
                    let scale = if cfg!(target_os = "windows") {
                        window.scale_factor()
                    } else {
                        1.
                    };
                    let height = (rect[1] + rect[3] - point[1]) / scale;
                    if point[0] >= rect[0]
                        && point[0] < rect[0] + rect[2]
                        && height >= 14.
                        && height <= rect[3] / scale - 72.
                    {
                        println!("mark:{}", height.round() as u16);
                    }
                }
                data if ready
                    && (data.starts_with("platforms:") || data.starts_with("config:")) =>
                {
                    invoke(data)
                }
                "edit" | "cancel" if visible => invoke(&action),
                "cat" | "dog" => {
                    species = action;
                    if visible {
                        invoke(&species);
                    }
                }
                "reset" | "toy" | "typing" | "happy" | "celebrate" | "startle" if visible => {
                    invoke(&action)
                }
                _ => {}
            },
            _ => {}
        }
        let now = Instant::now();
        let down = if now >= next_pointer {
            visible && !dragging && unsafe { primary_down() != 0 }
        } else {
            tracking.pressed
        };
        let button_changed = down != tracking.pressed;
        if now >= next_check || button_changed {
            let mut bounds = [0.; 4];
            // The platform helper fills x, y, width and height only for the foreground editor.
            let reuse = visible && !button_changed && now < refresh_editor;
            let active =
                ready && unsafe { editor_rect(pid, bounds.as_mut_ptr(), reuse as i32) != 0 };
            if !reuse {
                refresh_editor = now + IDLE;
            }
            let moved = active && visible && bounds != rect;
            if active && (!visible || bounds != rect) {
                position(&window, bounds, !visible || bounds[2..] != rect[2..]);
                rect = bounds;
            }
            if active != visible {
                visible = active;
                #[cfg(target_os = "macos")]
                if active {
                    use tao::platform::macos::WindowExtMacOS;
                    // Tao owns the NSWindow for the lifetime of the event loop.
                    unsafe { show_overlay(window.ns_window()) };
                } else {
                    window.set_visible(false);
                }
                #[cfg(target_os = "windows")]
                window.set_visible(active);
                if active {
                    invoke(&species);
                } else {
                    invoke("hide");
                    dragging = false;
                    boxes.clear();
                }
            }
            let interval = tracking.update(now, active && down, moved);
            next_check = now + if active { interval } else { HIDDEN };
        }
        if now >= next_pointer {
            let scale = if cfg!(target_os = "windows") {
                window.scale_factor()
            } else {
                1.
            };
            let hit = visible && (dragging || hit_test(rect, &boxes, scale));
            if hit != interactive && window.set_ignore_cursor_events(!hit).is_ok() {
                interactive = hit;
            }
            next_pointer = now + Duration::from_millis(40);
        }
        *flow = ControlFlow::WaitUntil(if visible {
            next_pointer.min(next_check)
        } else {
            next_check
        });
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn motion_extends_tracking_but_holding_a_click_does_not() {
        let start = Instant::now();
        let mut tracking = Tracking {
            fast_until: start,
            pressed: false,
        };
        assert_eq!(tracking.update(start, false, false), IDLE);
        assert_eq!(tracking.update(start, true, false), FRAME);
        assert_eq!(tracking.update(start + IDLE, true, false), IDLE);
        for i in 1..=60 {
            assert_eq!(tracking.update(start + IDLE + FRAME * i, true, true), FRAME);
        }
        assert_eq!(
            tracking.update(start + IDLE + FRAME * 61, false, false),
            FRAME
        );
        assert_eq!(
            tracking.update(start + IDLE + FRAME * 70, false, false),
            IDLE
        );
    }
}
