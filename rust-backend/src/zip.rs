use flate2::write::DeflateEncoder;
use flate2::Compression;
use std::io::Write;

fn crc32(data: &[u8]) -> u32 {
    let mut c: u32 = 0xffff_ffff;
    for &b in data {
        c ^= b as u32;
        for _ in 0..8 {
            c = if (c & 1) != 0 {
                0xedb8_8320 ^ (c >> 1)
            } else {
                c >> 1
            };
        }
    }
    !c
}

pub fn build_zip_buffer(files: &[(&str, &[u8])]) -> Vec<u8> {
    let mut local_parts = Vec::new();
    let mut central_parts = Vec::new();
    let mut offset: u32 = 0;

    for &(name, data) in files {
        let name_bytes = name.as_bytes();
        let mut encoder = DeflateEncoder::new(Vec::new(), Compression::default());
        encoder.write_all(data).expect("deflate write");
        let compressed = encoder.finish().expect("deflate finish");
        let checksum = crc32(data);

        let mut local = [0u8; 30];
        local[0..4].copy_from_slice(&0x0403_4b50u32.to_le_bytes());
        local[4..6].copy_from_slice(&20u16.to_le_bytes());
        local[6..8].copy_from_slice(&0x0800u16.to_le_bytes());
        local[8..10].copy_from_slice(&8u16.to_le_bytes()); // deflate
        local[14..18].copy_from_slice(&checksum.to_le_bytes());
        local[18..22].copy_from_slice(&(compressed.len() as u32).to_le_bytes());
        local[22..26].copy_from_slice(&(data.len() as u32).to_le_bytes());
        local[26..28].copy_from_slice(&(name_bytes.len() as u16).to_le_bytes());

        local_parts.extend_from_slice(&local);
        local_parts.extend_from_slice(name_bytes);
        local_parts.extend_from_slice(&compressed);

        let mut central = [0u8; 46];
        central[0..4].copy_from_slice(&0x0201_4b50u32.to_le_bytes());
        central[4..6].copy_from_slice(&20u16.to_le_bytes());
        central[6..8].copy_from_slice(&20u16.to_le_bytes());
        central[8..10].copy_from_slice(&0x0800u16.to_le_bytes());
        central[10..12].copy_from_slice(&8u16.to_le_bytes());
        central[16..20].copy_from_slice(&checksum.to_le_bytes());
        central[20..24].copy_from_slice(&(compressed.len() as u32).to_le_bytes());
        central[24..28].copy_from_slice(&(data.len() as u32).to_le_bytes());
        central[28..30].copy_from_slice(&(name_bytes.len() as u16).to_le_bytes());
        central[42..46].copy_from_slice(&offset.to_le_bytes());

        central_parts.extend_from_slice(&central);
        central_parts.extend_from_slice(name_bytes);

        offset = offset
            .saturating_add(30)
            .saturating_add(name_bytes.len() as u32)
            .saturating_add(compressed.len() as u32);
    }

    let central_len = central_parts.len() as u32;
    let count = files.len() as u16;

    let mut eocd = [0u8; 22];
    eocd[0..4].copy_from_slice(&0x0605_4b50u32.to_le_bytes());
    eocd[8..10].copy_from_slice(&count.to_le_bytes());
    eocd[10..12].copy_from_slice(&count.to_le_bytes());
    eocd[12..16].copy_from_slice(&central_len.to_le_bytes());
    eocd[16..20].copy_from_slice(&offset.to_le_bytes());

    let mut out = Vec::with_capacity(local_parts.len() + central_parts.len() + eocd.len());
    out.extend_from_slice(&local_parts);
    out.extend_from_slice(&central_parts);
    out.extend_from_slice(&eocd);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_valid_pkzip() {
        let zip = build_zip_buffer(&[
            ("hello.txt", b"itd-open"),
            ("nested/info.txt", b"rust-single-bin"),
        ]);
        assert_eq!(&zip[0..4], &0x0403_4b50u32.to_le_bytes());
        assert_eq!(&zip[zip.len() - 22..zip.len() - 18], &0x0605_4b50u32.to_le_bytes());
    }
}
