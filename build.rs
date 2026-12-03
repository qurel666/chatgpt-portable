fn main() {
    println!("cargo:rerun-if-changed=assets/app.rc");
    println!("cargo:rerun-if-changed=assets/app.ico");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        embed_resource::compile_for("assets/app.rc", ["chatgpt-portable"], embed_resource::NONE)
            .manifest_required()
            .expect("could not embed the Windows icon");
    }
}
