// Windows 子系统声明仅为与桌面壳保持同一入口模板；Android 不走 main。
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    note_mobile_lib::run()
}
