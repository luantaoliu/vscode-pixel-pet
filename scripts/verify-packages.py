"""Check all native binaries and manifests before publishing the four VSIX files."""
import json
import struct
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from zipfile import ZipFile


def check(condition, message):
    if not condition:
        raise ValueError(message)


root = Path(sys.argv[1])
manifest = json.loads(Path('package.json').read_text())
files = list(root.rglob('*.vsix'))
check(len(files) == 4, f'Expected four packages, found {len(files)}')
targets = {'darwin-arm64', 'darwin-x64', 'win32-arm64', 'win32-x64'}
for file in files:
    with ZipFile(file) as archive:
        check(archive.testzip() is None, f'Corrupt package: {file}')
        meta = ET.fromstring(archive.read('extension.vsixmanifest')).find('.//{*}Identity')
        target = meta.get('TargetPlatform')
        check(target in targets, f'Unexpected or duplicate target: {target}')
        targets.remove(target)
        pkg = json.loads(archive.read('extension/package.json'))
        for field, attr in [('name', 'Id'), ('publisher', 'Publisher'), ('version', 'Version')]:
            check(pkg[field] == manifest[field] == meta.get(attr), f'{file}: wrong {field}')
        for name in ('dist/pet.html', 'src/extension.cjs', 'media/demo.gif'):
            check(archive.getinfo('extension/' + name).file_size > 0, f'{file}: empty {name}')
        system, cpu = target.split('-')
        binary = 'extension/bin/pixel-pet'
        if system == 'win32':
            data = archive.read(binary + '.exe')
            offset = struct.unpack_from('<I', data, 60)[0]
            signature, machine = struct.unpack_from('<4sH', data, offset)
            valid = signature == b'PE\0\0' and machine == {'arm64': 0xaa64, 'x64': 0x8664}[cpu]
        else:
            check((archive.getinfo(binary).external_attr >> 16) & 0o111, f'{file}: not executable')
            magic, machine = struct.unpack_from('<II', archive.read(binary))
            valid = magic == 0xfeedfacf and machine == {'arm64': 0x100000c, 'x64': 0x1000007}[cpu]
        check(valid, f'{file}: binary does not match {target}')
        print(f"{pkg['publisher']}.{pkg['name']} {pkg['version']} {target} OK")
