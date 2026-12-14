import { copyFile, mkdir } from 'node:fs/promises'
const name = process.platform === 'win32' ? 'pixel-pet.exe' : 'pixel-pet'
await mkdir('bin', { recursive: true })
await copyFile('native/target/release/' + name, 'bin/' + name)
