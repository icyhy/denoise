// 添加全局错误处理
window.addEventListener('error', (event) => {
    console.error('全局错误捕获:', event.error);
    console.error('错误文件:', event.filename);
    console.error('错误行号:', event.lineno);
    console.error('错误列号:', event.colno);
    if (document.getElementById('status-message')) {
        document.getElementById('status-message').textContent = `加载出错: ${event.error.message}`;
    }
});

document.addEventListener('DOMContentLoaded', () => {
    const fileInput = document.getElementById('file-input');
    const selectFileBtn = document.getElementById('select-file-btn');
    const filePath = document.getElementById('file-path');
    const processBtn = document.getElementById('process-btn');
    const originalImage = document.getElementById('original-image');
    const resultImage = document.getElementById('result-image');
    const originalSlider = document.getElementById('original-slider');
    const resultSlider = document.getElementById('result-slider');
    const originalFrame = document.getElementById('original-frame');
    const resultFrame = document.getElementById('result-frame');
    const statusMessage = document.getElementById('status-message');
    const progressBar = document.getElementById('progress-bar');
    const progressText = document.getElementById('progress-text');
    const originalFileList = document.getElementById('original-file-list');
    const processedFileList = document.getElementById('processed-file-list');


    let currentFile = null;
    let originalFrameCount = 0;
    let resultFrameCount = 0;
    let currentOriginalFrame = 0;
    let currentResultFrame = 0;
    let originalFrames = []; // 存储原始帧的URL
    let resultFrames = [];   // 存储处理后帧的URL
    let uploadedFiles = {};  // 存储已上传的文件 {文件名: 文件数据}
    let processedFiles = {}; // 存储已处理的文件 {文件名: 处理结果数据}
    let selectedOriginalFile = null;
    let selectedProcessedFile = null;

    // 选择文件按钮点击事件
    selectFileBtn.addEventListener('click', () => {
        fileInput.click();
    });

    // 文件选择变化事件
    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            currentFile = e.target.files[0];
            filePath.value = currentFile.name;
            processBtn.disabled = false;
            statusMessage.textContent = '正在加载图像...';

            // 清空之前的图像和帧数据
            originalImage.innerHTML = '';
            resultImage.innerHTML = '';
            originalFrames = [];
            resultFrames = [];
            updateSlider(originalSlider, originalFrame, 0, 0);
            updateSlider(resultSlider, resultFrame, 0, 0);

            // 保存文件信息
            const fileName = currentFile.name;
            console.log('文件已选择:', fileName);

            // 仅上传文件以获取原始帧信息，不上传处理
            const formData = new FormData();
            formData.append('file', currentFile);
            formData.append('only_load', 'true');

            fetch('/api/process', {
                method: 'POST',
                body: formData,
                // 添加上传进度监听
                onprogress: function(e) {
                    if (e.lengthComputable) {
                        const percent = Math.round((e.loaded / e.total) * 100);
                        progressBar.style.width = percent + '%';
                        progressText.textContent = percent + '%';
                    }
                }
            }) .then(response => {
                if (!response.ok) {
                    throw new Error('加载请求失败');
                }
                return response.json();
            }) .then(data => {
                statusMessage.textContent = data.message || '图像加载完成';
                progressBar.style.width = '100%';

                // 保存文件信息
                uploadedFiles[fileName] = parseInt(data.original_frames) || 10; // 默认为10帧
                // 处理后文件暂时设为空
                processedFiles[fileName] = 0;
                console.log('保存的文件数据:', uploadedFiles);

                // 更新文件列表
                updateFileLists();
                console.log('文件列表已更新');

                // 选择刚上传的文件
                selectOriginalFile(fileName);
            }) .catch(error => {
                statusMessage.textContent = `加载出错: ${error.message}`;
                progressBar.style.width = '0%';
            });
        }
    });

    // 处理按钮点击事件
    processBtn.addEventListener('click', () => {
        if (!currentFile) return;

        statusMessage.textContent = '正在上传并处理图像...';
        progressBar.style.width = '0%';
        processBtn.disabled = true;

        const formData = new FormData();
        formData.append('file', currentFile);

        fetch('/api/process', {
            method: 'POST',
            body: formData
        }) .then(response => {
            if (!response.ok) {
                throw new Error('处理请求失败');
            }
            return response.json();
        }) .then(data => {
            statusMessage.textContent = data.message || '处理完成';
            progressBar.style.width = '100%';

            // 更新帧计数
            originalFrameCount = data.original_frames || 0;
            resultFrameCount = data.denoised_frames || 0;

            // 更新处理后文件信息
            if (currentFile) {
                processedFiles[currentFile.name] = resultFrameCount;
                selectedProcessedFile = currentFile.name; // 设置选中的处理后文件
                updateFileLists();
            }
            // 更新滑动条
            currentOriginalFrame = 0;
            currentResultFrame = 0;
            updateSlider(originalSlider, originalFrame, originalFrameCount, currentOriginalFrame);
            updateSlider(resultSlider, resultFrame, resultFrameCount, currentResultFrame);

            // 加载第一帧
            loadOriginalFrame(currentOriginalFrame);
            loadResultFrame(currentResultFrame);

            processBtn.disabled = false;
        }) .catch(error => {
            statusMessage.textContent = `处理出错: ${error.message}`;
            processBtn.disabled = false;
        });
    });

    // 更新滑动条
    function updateSlider(slider, frameDisplay, maxFrames, currentFrame) {
        slider.max = maxFrames > 0 ? maxFrames - 1 : 0;
        slider.value = currentFrame;
        frameDisplay.textContent = `帧: ${currentFrame + 1}/${maxFrames}`;
    }





    // 更新文件列表
    function updateFileLists() {
        // 清空列表
        originalFileList.innerHTML = '';
        processedFileList.innerHTML = '';

        // 更新原始文件列表
        Object.keys(uploadedFiles).forEach(fileName => {
            const li = document.createElement('li');
            li.innerHTML = `
                <span class="file-name">${fileName}</span>
                <button class="delete-btn" data-file="${fileName}">删除</button>
            `;
            li.querySelector('.file-name').addEventListener('click', () => selectOriginalFile(fileName));
            li.querySelector('.delete-btn').addEventListener('click', (e) => {
                e.stopPropagation(); // 防止触发文件选择事件
                deleteOriginalFile(fileName);
            });
            if (fileName === selectedOriginalFile) {
                li.classList.add('selected');
            }
            originalFileList.appendChild(li);
        });

        // 更新处理后文件列表
        Object.keys(processedFiles).forEach(fileName => {
            const li = document.createElement('li');
            li.innerHTML = `
                <span class="file-name">${fileName}</span>
                <button class="download-btn" data-file="${fileName}">下载</button>
            `;
            li.querySelector('.file-name').addEventListener('click', () => selectProcessedFile(fileName));
            li.querySelector('.download-btn').addEventListener('click', (e) => {
                e.stopPropagation(); // 防止触发文件选择事件
                downloadProcessedFile(fileName);
            });
            if (fileName === selectedProcessedFile) {
                li.classList.add('selected');
            }
            processedFileList.appendChild(li);
        });
    }

    // 删除原始文件
    function deleteOriginalFile(fileName) {
        if (confirm(`确定要删除文件 "${fileName}" 吗？`)) {
            // 从上传文件列表中删除
            delete uploadedFiles[fileName];
            
            // 如果该文件被选中，则取消选择
            if (fileName === selectedOriginalFile) {
                selectedOriginalFile = null;
                originalImage.innerHTML = '';
                resultImage.innerHTML = '';
                updateSlider(originalSlider, originalFrame, 0, 0);
                updateSlider(resultSlider, resultFrame, 0, 0);
            }
            
            // 删除对应的处理后文件
            if (fileName in processedFiles) {
                delete processedFiles[fileName];
                if (fileName === selectedProcessedFile) {
                    selectedProcessedFile = null;
                }
            }
            
            // 更新文件列表
            updateFileLists();
            statusMessage.textContent = `文件 "${fileName}" 已删除`;
        }
    }

    // 下载处理后文件
    function downloadProcessedFile(fileName) {
        statusMessage.textContent = `正在下载文件 "${fileName}"...`;
        
        // 调用后端API下载文件
        fetch(`/api/download?filename=${encodeURIComponent(fileName)}`)
            .then(response => {
                if (!response.ok) {
                    throw new Error('下载请求失败');
                }
                return response.blob();
            })
            .then(blob => {
                // 创建下载链接
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                
                // 清理
                setTimeout(() => {
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                    statusMessage.textContent = `文件 "${fileName}" 下载完成`;
                }, 0);
            })
            .catch(error => {
                statusMessage.textContent = `下载出错: ${error.message}`;
            });
    }

    // 选择原始文件
    function selectOriginalFile(fileName) {
        selectedOriginalFile = fileName;
        originalFrameCount = uploadedFiles[fileName] || 0;
        currentOriginalFrame = 0;
        updateSlider(originalSlider, originalFrame, originalFrameCount, currentOriginalFrame);
        loadOriginalFrame(currentOriginalFrame);

        // 如果有对应的处理后文件，自动加载
        if (processedFiles[fileName]) {
            selectProcessedFile(fileName);
        } else {
            // 否则清空处理结果
            resultImage.innerHTML = '';
            resultFrameCount = 0;
            updateSlider(resultSlider, resultFrame, 0, 0);
        }

        updateFileLists();
    }

    // 选择处理后文件
    function selectProcessedFile(fileName) {
        selectedProcessedFile = fileName;
        resultFrameCount = processedFiles[fileName] || 0;
        currentResultFrame = 0;
        updateSlider(resultSlider, resultFrame, resultFrameCount, currentResultFrame);
        loadResultFrame(currentResultFrame);
        updateFileLists();
    }

    // 加载原始帧
    function loadOriginalFrame(frameIndex) {
        console.log('加载原始帧:', frameIndex, '总帧数:', originalFrameCount);
        if (frameIndex < 0 || frameIndex >= originalFrameCount || !selectedOriginalFile) return;

        // 从后端API获取真实图像
        const url = `/api/frame?filename=${encodeURIComponent(selectedOriginalFile)}&frame_index=${frameIndex}&type=original`;
        originalImage.innerHTML = `<img src="${url}" alt="原始图像帧 ${frameIndex + 1}" style="max-width: 100%; max-height: 100%;">`;
    }

    // 加载结果帧
    function loadResultFrame(frameIndex) {
        console.log('加载结果帧:', frameIndex, '总帧数:', resultFrameCount, '选中文件:', selectedProcessedFile);
        if (frameIndex < 0 || frameIndex >= resultFrameCount || !selectedProcessedFile) {
            console.log('加载结果帧失败: 无效参数');
            return;
        }

        if (!resultImage) {
            console.log('加载结果帧失败: resultImage元素不存在');
            return;
        }

        // 从后端API获取真实图像
        const url = `/api/frame?filename=${encodeURIComponent(selectedProcessedFile)}&frame_index=${frameIndex}&type=denoised`;
        const img = document.createElement('img');
        img.src = url;
        img.alt = `处理结果帧 ${frameIndex + 1}`;
        img.style.maxWidth = '100%';
        img.style.maxHeight = '100%';

        // 添加错误处理
        img.onerror = function() {
            console.error('图像加载失败:', url);
            resultImage.innerHTML = `<div class="error-message">图像加载失败</div>`;
        };

        resultImage.innerHTML = '';
        resultImage.appendChild(img);
    }

    // 原始图像滑动条变化事件
    originalSlider.addEventListener('input', (e) => {
        currentOriginalFrame = parseInt(e.target.value);
        originalFrame.textContent = `帧: ${currentOriginalFrame + 1}/${originalFrameCount}`;
        loadOriginalFrame(currentOriginalFrame);
    });

    // 结果图像滑动条变化事件
    resultSlider.addEventListener('input', (e) => {
        currentResultFrame = parseInt(e.target.value);
        resultFrame.textContent = `帧: ${currentResultFrame + 1}/${resultFrameCount}`;
        loadResultFrame(currentResultFrame);
    });


});