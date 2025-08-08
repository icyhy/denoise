from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
import numpy as np
import cv2
import os
import tempfile

app = Flask(__name__, static_folder='frontend', static_url_path='/')
CORS(app)  # 允许跨域访问

# 配置大文件上传
app.config['MAX_CONTENT_LENGTH'] = 1000 * 1024 * 1024  # 1000MB
app.config['UPLOAD_FOLDER'] = tempfile.gettempdir()
app.config['TEMPLATES_AUTO_RELOAD'] = True

# 模拟降噪模型
def denoise_image(image_array):
    # 这里只是一个简单的降噪示例，实际应用中应该替换为训练好的模型
    denoised_array = np.clip(image_array * 0.9, 0, 255).astype(np.uint8)
    return denoised_array

# 自动对比度调整
def auto_contrast(image_array):
    # 使用OpenCV的对比度调整
    if image_array.dtype == np.uint16:
        # 16位图像先转换为8位
        image_8bit = cv2.convertScaleAbs(image_array, alpha=(255.0/65535.0))
        adjusted_8bit = cv2.equalizeHist(image_8bit)
        # 转回16位（如果需要）
        return cv2.convertScaleAbs(adjusted_8bit, alpha=(65535.0/255.0)).astype(np.uint16)
    else:
        return cv2.equalizeHist(image_array.astype(np.uint8))

# 处理TIF文件
def process_tif_file(file_path):
    try:
        # 使用OpenCV的imreadmulti读取多页TIF文件
        ret, frames = cv2.imreadmulti(file_path, [], cv2.IMREAD_GRAYSCALE)
        if not ret:
            return None
        return frames
    except Exception as e:
        print(f"处理TIF文件出错: {e}")
        return None

# 全局变量存储帧数据
frame_storage = {
    'original': {},  # {文件名: [原始帧数组列表]}
    'denoised': {},  # {文件名: [降噪后帧数组列表]}
    'file_paths': {}  # {文件名: 临时文件路径}
}

# 动态将帧转换为PNG并返回
def convert_frame_to_png(frame_array):
    # 确保数据类型正确
    if frame_array.dtype == np.uint16:
        # 16位图像转换为8位以便保存为PNG
        frame_array = cv2.convertScaleAbs(frame_array, alpha=(255.0/65535.0))
        # 应用对比度调整
        frame_array = auto_contrast(frame_array)
    elif frame_array.dtype != np.uint8:
        frame_array = frame_array.astype(np.uint8)
        # 应用对比度调整
        frame_array = auto_contrast(frame_array)
    else:
        # 对8位图像也应用对比度调整
        frame_array = auto_contrast(frame_array)
    
    temp_file = tempfile.NamedTemporaryFile(suffix='.png', delete=False)
    cv2.imwrite(temp_file.name, frame_array)
    temp_file.close()
    return temp_file.name

@app.route('/api/process', methods=['POST'])
def process_image():
    if 'file' not in request.files:
        return jsonify({'error': '没有文件上传'}), 400

    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': '没有选择文件'}), 400

    # 检查是否仅加载图像而不处理
    only_load = request.form.get('only_load', 'false').lower() == 'true'

    if file and (file.filename.endswith('.tif') or file.filename.endswith('.tiff')):
        # 保存上传的文件
        temp_dir = tempfile.mkdtemp()
        file_path = os.path.join(temp_dir, file.filename)
        file.save(file_path)

        # 处理TIF文件
        frames = process_tif_file(file_path)
        if frames is None:
            return jsonify({'error': '处理文件失败'}), 500

        # 存储原始帧数据
        frame_storage['original'][file.filename] = frames
        frame_storage['file_paths'][file.filename] = file_path

        if only_load:
            # 仅加载，不进行降噪处理
            frame_storage['denoised'][file.filename] = []
            return jsonify({
                'original_frames': len(frames),
                'denoised_frames': 0,
                'message': '图像加载完成'
            })
        else:
            # 降噪处理
            denoised_frames = []
            for frame in frames:
                denoised_frame = denoise_image(frame)
                denoised_frames.append(denoised_frame)

            # 存储处理后的帧数据
            frame_storage['denoised'][file.filename] = denoised_frames

            return jsonify({
                'original_frames': len(frames),
                'denoised_frames': len(denoised_frames),
                'message': '处理成功'
            })
    else:
        return jsonify({'error': '只支持TIF格式文件'}), 400

@app.route('/api/frame', methods=['GET'])
def get_frame():
    filename = request.args.get('filename')
    frame_index = int(request.args.get('frame_index', 0))
    frame_type = request.args.get('type', 'original')  # 'original' or 'denoised'

    print(f"filename: {filename}")
    if not filename or frame_type not in frame_storage or filename not in frame_storage[frame_type]:
        return jsonify({'error': '无效的请求参数'}), 400

    frames = frame_storage[frame_type][filename]
    if frame_index < 0 or frame_index >= len(frames):
        return jsonify({'error': '帧索引超出范围'}), 400

    # 动态转换为PNG
    frame_array = frames[frame_index]
    frame_path = convert_frame_to_png(frame_array)
    try:
        return send_file(frame_path, mimetype='image/png')
    except Exception as e:
        return jsonify({'error': f'无法加载图像: {str(e)}'}), 500


@app.route('/api/auto-contrast', methods=['POST'])
def adjust_auto_contrast():
    data = request.json
    frame_index = data.get('frame_index', 0)
    is_original = data.get('is_original', True)
    filename = data.get('filename')

    if not filename:
        return jsonify({'error': '文件名不能为空'}), 400

    frame_type = 'original' if is_original else 'denoised'
    if frame_type not in frame_storage or filename not in frame_storage[frame_type]:
        return jsonify({'error': '无效的文件名'}), 400

    frames = frame_storage[frame_type][filename]
    if frame_index < 0 or frame_index >= len(frames):
        return jsonify({'error': '帧索引超出范围'}), 400

    # 获取原始帧数据并调整对比度
    frame_array = frames[frame_index]
    adjusted_array = auto_contrast(frame_array)

    # 保存调整后的图像到临时文件
    temp_file = tempfile.NamedTemporaryFile(suffix='.png', delete=False)
    # 确保数据类型正确
    if adjusted_array.dtype == np.uint16:
        adjusted_array = cv2.convertScaleAbs(adjusted_array, alpha=(255.0/65535.0))
    cv2.imwrite(temp_file.name, adjusted_array)
    temp_file.close()

    return send_file(temp_file.name, mimetype='image/png')

@app.route('/api/delete-file', methods=['POST'])
def delete_file():
    data = request.json
    filename = data.get('filename')

    if not filename:
        return jsonify({'error': '文件名不能为空'}), 400

    # 删除存储的帧数据
    if filename in frame_storage['original']:
        del frame_storage['original'][filename]
    if filename in frame_storage['denoised']:
        del frame_storage['denoised'][filename]
    
    # 删除临时文件
    if filename in frame_storage['file_paths']:
        file_path = frame_storage['file_paths'][filename]
        if os.path.exists(file_path):
            os.remove(file_path)
        del frame_storage['file_paths'][filename]

    return jsonify({'message': '文件已成功删除'})

@app.route('/api/download', methods=['GET'])
def download_file():
    filename = request.args.get('filename')

    if not filename or filename not in frame_storage['denoised']:
        return jsonify({'error': '无效的文件名'}), 400

    denoised_frames = frame_storage['denoised'][filename]
    if not denoised_frames:
        return jsonify({'error': '没有可下载的处理后帧数据'}), 400

    try:
        # 创建临时文件保存处理后的TIF
        temp_dir = tempfile.mkdtemp()
        output_path = os.path.join(temp_dir, f'processed_{filename}')

        # 保存所有帧到多页TIF
        # 确保frames是正确的格式
        success = cv2.imwritemulti(output_path, denoised_frames)
        if not success:
            # 尝试保存为单页TIF
            if len(denoised_frames) == 1:
                success = cv2.imwrite(output_path, denoised_frames[0])
                if not success:
                    raise Exception('保存单页TIF文件失败')
            else:
                raise Exception('保存多页TIF文件失败')

        # 发送文件给客户端
        response = send_file(output_path, as_attachment=True,
                            download_name=f'processed_{filename}',
                            mimetype='image/tiff')

        return response
    except Exception as e:
        print(f'下载错误: {e}')
        return jsonify({'error': f'下载失败: {str(e)}'}), 500

@app.route('/')
def index():
    return send_file('frontend/index.html')

if __name__ == '__main__':
    app.run(debug=True, port=5000)