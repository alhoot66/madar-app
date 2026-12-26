#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // نافذة البرنامج لا تفتح نوافذ جديدة، فروابط target="_blank" (واتساب) تُفتح في برنامجها أو المتصفح.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_opener::init());
    builder
        .run(tauri::generate_context!())
        .expect("تعذر تشغيل مدار");
}
