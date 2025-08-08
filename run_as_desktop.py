import sys
import os
import threading
import time
from PyQt5.QtWidgets import QApplication, QMainWindow
from PyQt5 import QtGui
from PyQt5.QtWebEngineWidgets import QWebEngineView
from PyQt5.QtCore import Qt, QUrl
from app import app

class MainWindow(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle('图像降噪处理')
        self.setGeometry(100, 100, 1200, 800)
        # 设置窗口图标
        self.setWindowIcon(QtGui.QIcon('frontend/icon.svg'))
        
        # 创建浏览器视图
        self.browser = QWebEngineView()
        self.setCentralWidget(self.browser)
        
        # 隐藏标题栏和边框
        # self.setWindowFlags(Qt.FramelessWindowHint)
        
    def load_url(self, url):
        self.browser.load(QUrl(url))

def run_flask():
    # 运行Flask应用
    app.run(debug=False, port=5000, use_reloader=False)
if __name__ == '__main__':
    # 启动Flask服务器在后台线程
    flask_thread = threading.Thread(target=run_flask)
    flask_thread.daemon = True
    flask_thread.start()
    
    # 等待Flask服务器启动
    time.sleep(2)
    
    # 创建并显示GUI
    qt_app = QApplication(sys.argv)
    window = MainWindow()
    window.load_url('http://127.0.0.1:5000/')
    window.show()
    
    sys.exit(qt_app.exec_())