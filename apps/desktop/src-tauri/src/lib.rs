use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;

use rand::RngCore;
use serde::Serialize;
use tauri::{Manager, RunEvent};

const SERVER_PORT: u16 = 4319;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ServerInfo {
    url: String,
    admin_token: String,
}

struct ServerState {
    info: ServerInfo,
    child: Mutex<Option<Child>>,
}

#[tauri::command]
fn server_info(state: tauri::State<'_, ServerState>) -> ServerInfo {
    state.info.clone()
}

fn random_token() -> String {
    let mut bytes = [0u8; 32];
    rand::rng().fill_bytes(&mut bytes);
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Em desenvolvimento roda o TypeScript direto com o bun; no app empacotado usa o binário embutido.
fn server_command() -> Command {
    if cfg!(debug_assertions) {
        let entry = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../server/src/index.ts");
        let mut cmd = Command::new("bun");
        cmd.arg(entry);
        cmd
    } else {
        let exe = std::env::current_exe().expect("caminho do executável");
        let name = if cfg!(windows) { "configit-server.exe" } else { "configit-server" };
        Command::new(exe.with_file_name(name))
    }
}

fn spawn_server(data_dir: PathBuf, admin_token: &str) -> std::io::Result<Child> {
    let mut cmd = server_command();
    cmd.env("CONFIGIT_PORT", SERVER_PORT.to_string())
        .env("CONFIGIT_DATA_DIR", data_dir)
        .env("CONFIGIT_ADMIN_TOKEN", admin_token)
        .env("CONFIGIT_PARENT_STDIN", "1")
        .stdin(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd.spawn()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            let admin_token = random_token();
            let child = spawn_server(data_dir, &admin_token)?;
            app.manage(ServerState {
                info: ServerInfo {
                    url: format!("http://127.0.0.1:{SERVER_PORT}"),
                    admin_token,
                },
                child: Mutex::new(Some(child)),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![server_info])
        .build(tauri::generate_context!())
        .expect("erro ao iniciar o ConfigIT");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            let state = handle.state::<ServerState>();
            if let Some(mut child) = state.child.lock().ok().and_then(|mut c| c.take()) {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    });
}
