fn main() {
    let mut build = cc::Build::new();
    if std::env::var("CARGO_CFG_TARGET_OS").unwrap() == "macos" {
        build.file("src/mac.m").flag("-fobjc-arc");
        println!("cargo:rustc-link-lib=framework=AppKit");
        println!("cargo:rustc-link-lib=framework=CoreGraphics");
    } else {
        build.file("src/windows.c");
        println!("cargo:rustc-link-lib=user32");
    }
    println!("cargo:rerun-if-changed=src/mac.m");
    println!("cargo:rerun-if-changed=src/windows.c");
    build.compile("editor_geometry");
}
