// main.js (主进程文件)
const { app, BrowserWindow } = require('electron')
const path = require('path')

function createWindow() {
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    })

    // 加载本地文件
    win.loadFile('index.html')

    // 可选：打开开发者工具
    // win.webContents.openDevTools()
}

app.whenReady().then(createWindow)