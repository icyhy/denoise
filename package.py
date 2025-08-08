import os
import subprocess
import shutil

# 清理之前的构建文件
if os.path.exists('dist'):
    shutil.rmtree('dist')
if os.path.exists('build'):
    shutil.rmtree('build')
if os.path.exists('图像降噪处理.spec'):
    os.remove('图像降噪处理.spec')

# 使用PyInstaller打包
command = [
    'pyinstaller',
    '--onefile',
    '--windowed',
    '--name=图像降噪处理',
    '--add-data=frontend;frontend',
    'run_as_desktop.py'
]

subprocess.run(command, check=True)

print('打包完成！可执行文件位于dist目录下。')