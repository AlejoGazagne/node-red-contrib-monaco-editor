const path = require('path');
const fs = require('fs');
let __monacoStaticMounted = false;

module.exports = function (RED) {
    // montaje estático de Monaco en el mismo origen
    if (!__monacoStaticMounted) {
        try {
            // cargar express
            const express = require('express');
            const monacoPkgDir = path.dirname(require.resolve('monaco-editor/package.json'));
            const monacoVsPath = path.join(monacoPkgDir, 'min', 'vs');
            // servir /monaco-vs/* desde node_modules/monaco-editor/min/vs
            RED.httpAdmin.use('/monaco-vs', express.static(monacoVsPath, { maxAge: '1y', immutable: true }));
            
            // definir endpoints para workers específicos
            // Editor (default)
            RED.httpAdmin.get('/monaco-worker.js', function(req, res) {
                res.set('Content-Type', 'application/javascript');
                res.send(
                    "self.MonacoEnvironment = { baseUrl: '/monaco-vs/' };\n" +
                    "console.log('[Monaco Worker] editor (local) baseUrl=', self.MonacoEnvironment.baseUrl);\n" +
                    "try { importScripts('/monaco-vs/vs/editor/editor.worker.js'); } catch (e) { console.error('[Monaco Worker] editor failed:', e); }\n"
                );
            });
            // JSON
            RED.httpAdmin.get('/jsonWorker.js', function(req, res) {
                res.set('Content-Type', 'application/javascript');
                res.send(
                    "self.MonacoEnvironment = { baseUrl: '/monaco-vs/' };\n" +
                    "console.log('[Monaco Worker] json (local) baseUrl=', self.MonacoEnvironment.baseUrl);\n" +
                    "try { importScripts('/monaco-vs/vs/language/json/json.worker.js'); } catch (e) { console.error('[Monaco Worker] json failed:', e); }\n"
                );
            });
            // CSS
            RED.httpAdmin.get('/cssWorker.js', function(req, res) {
                res.set('Content-Type', 'application/javascript');
                res.send(
                    "self.MonacoEnvironment = { baseUrl: '/monaco-vs/' };\n" +
                    "console.log('[Monaco Worker] css (local) baseUrl=', self.MonacoEnvironment.baseUrl);\n" +
                    "try { importScripts('/monaco-vs/vs/language/css/css.worker.js'); } catch (e) { console.error('[Monaco Worker] css failed:', e); }\n"
                );
            });
            // HTML
            RED.httpAdmin.get('/htmlWorker.js', function(req, res) {
                res.set('Content-Type', 'application/javascript');
                res.send(
                    "self.MonacoEnvironment = { baseUrl: '/monaco-vs/' };\n" +
                    "console.log('[Monaco Worker] html (local) baseUrl=', self.MonacoEnvironment.baseUrl);\n" +
                    "try { importScripts('/monaco-vs/vs/language/html/html.worker.js'); } catch (e) { console.error('[Monaco Worker] html failed:', e); }\n"
                );
            });
            // TypeScript / JavaScript
            RED.httpAdmin.get('/typescriptWorker.js', function(req, res) {
                res.set('Content-Type', 'application/javascript');
                res.send(
                    "self.MonacoEnvironment = { baseUrl: '/monaco-vs/' };\n" +
                    "console.log('[Monaco Worker] ts (local) baseUrl=', self.MonacoEnvironment.baseUrl);\n" +
                    "try { importScripts('/monaco-vs/vs/language/typescript/ts.worker.js'); } catch (e) { console.error('[Monaco Worker] ts failed:', e); }\n"
                );
            });
            __monacoStaticMounted = true;
        } catch (e) {
            // si monaco-editor no está instalado aún, no montar; el nodo seguirá funcionando (CDN/otras rutas)
        }
    }
    function MonacoEditorNode(config) {
        RED.nodes.createNode(this, config);
        var node = this;
        
        // Sistema de syntax providers
        // Registro de motores de sintaxis/plantillas soportados
        const syntaxProviders = {
            // Lenguajes base
            javascript: {
                extensions: ['.js'],
                monacoLanguage: 'javascript',
                category: 'programming'
            },
            json: {
                extensions: ['.json'],
                monacoLanguage: 'json',
                category: 'data'
            },
            html: {
                extensions: ['.html', '.htm'],
                monacoLanguage: 'html',
                category: 'markup'
            },
            css: {
                extensions: ['.css'],
                monacoLanguage: 'css',
                category: 'style'
            },
            
        };

        // Mapeo de lenguajes
        const languageMap = {
            'js': 'javascript',
            'json': 'json',
            'html': 'html',
            'css': 'css'
        };

        // Función para generar HTML dinámico completo
        function generateEditorHTML(options) {
            const {
                language = 'javascript',
                endpointGet = '',
                endpointSet = '',
                filePath = '',
                authType = 'none',
                basicUser = '',
                basicPass = '',
                authToken = '',
                tokenParam = 'token',
                initialContent = '// Escribe tu código aquí...\n'
            } = options;
            // Etiqueta a mostrar en el indicador de lenguaje
            const languageLabel = (language && language !== 'plaintext') ? language.toUpperCase() : 'SIN DEFINIR';

            return `<!doctype html>
<html lang="es">
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Monaco Editor - Node-RED</title>
    <style>
        * {
            box-sizing: border-box;
        }
        
        html, body {
            height: 100%;
            margin: 0;
            padding: 0;
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
            background: #fafafa;
            color: #1a1a1a;
        }
        
        #container {
            height: 100vh;
            display: flex;
            flex-direction: column;
            background: #ffffff;
            border: 1px solid #e5e7eb;
        }
        
        #toolbar {
            position: relative;
            z-index: 1000;
            height: 48px;
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 0 16px;
            background: #ffffff;
            border-bottom: 1px solid #e5e7eb;
            box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
        }
        
        #editor-container {
            flex: 1;
            position: relative;
            overflow: hidden;
        }
        
        #editor {
            width: 100%;
            height: 100%;
        }
        
        .btn {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 6px 12px;
            border: 1px solid #d1d5db;
            background: #ffffff;
            color: #374151;
            border-radius: 6px;
            font-size: 13px;
            font-weight: 500;
            cursor: pointer;
            transition: all 0.15s ease;
            text-decoration: none;
            outline: none;
        }
        
        #fileSelector {
            font-family: inherit;
            min-width: 200px;
            max-width: 300px;
        }
        
        .btn:hover:not(:disabled) {
            background: #f9fafb;
            border-color: #9ca3af;
            color: #111827;
        }
        
        .btn:active:not(:disabled) {
            background: #f3f4f6;
            transform: translateY(0.5px);
        }
        
        .btn:disabled {
            opacity: 0.5;
            cursor: not-allowed;
            color: #9ca3af;
        }
        
        .btn.primary {
            background: #2563eb;
            border-color: #2563eb;
            color: #ffffff;
        }
        
        .btn.primary:hover:not(:disabled) {
            background: #1d4ed8;
            border-color: #1d4ed8;
        }
        
        .btn.primary:active:not(:disabled) {
            background: #1e40af;
        }
        
        .btn-icon {
            font-size: 14px;
        }
        
        #language-indicator {
            display: inline-flex;
            align-items: center;
            padding: 4px 8px;
            background: #f3f4f6;
            border: 1px solid #e5e7eb;
            border-radius: 4px;
            font-size: 11px;
            font-weight: 600;
            color: #6b7280;
            text-transform: uppercase;
            letter-spacing: 0.025em;
        }
        
        #status {
            margin-left: auto;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 4px 8px;
            font-family: 'SF Mono', Monaco, 'Cascadia Code', 'Roboto Mono', monospace;
            font-size: 12px;
            color: #6b7280;
            background: #f9fafb;
            border: 1px solid #e5e7eb;
            border-radius: 4px;
        }
        
        #status.loading {
            color: #2563eb;
        }
        
        #status.error {
            color: #dc2626;
            background: #fef2f2;
            border-color: #fecaca;
        }
        
        #status.success {
            color: #059669;
            background: #f0fdf4;
            border-color: #bbf7d0;
        }
        
        .status-dot {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: currentColor;
            opacity: 0.7;
        }
        
        .status-dot.pulse {
            animation: pulse 2s ease-in-out infinite;
        }
        
        @keyframes pulse {
            0%, 100% { opacity: 0.7; }
            50% { opacity: 1; }
        }
        
        /* Responsive */
        @media (max-width: 640px) {
            #toolbar {
                padding: 0 12px;
                gap: 6px;
            }
            
            .btn {
                padding: 6px 10px;
                font-size: 12px;
            }
            
            #language-indicator {
                display: none;
            }
        }
    </style>
</head>
<body>
    <div id="container">
        <div id="toolbar">
            <select id="fileSelector" class="btn" style="min-width: 200px; max-width: 300px;">
                <option value="">Seleccionar archivo...</option>
            </select>
            <button id="saveBtn" class="btn primary" disabled>
                <span class="btn-icon">💾</span>
                <span>Guardar</span>
            </button>
            <button id="reloadBtn" class="btn" disabled>
                <span class="btn-icon">↻</span>
                <span>Recargar</span>
            </button>
            <div id="language-indicator">${languageLabel}</div>
            <div id="status">
                <span class="status-dot"></span>
                <span id="status-text">Inicializando...</span>
            </div>
        </div>
        <div id="editor-container">
            <div id="editor"></div>
        </div>
    </div>

    <script src="${__monacoStaticMounted ? '/monaco-vs/vs/loader.js' : 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.34.1/min/vs/loader.js'}"></script>
    <script>
        // Configuración de workers
        
        // Mapeamos solo los lenguajes que nos interesan (html, css, json, js/ts)
        (function(){
            var USE_LOCAL = ${__monacoStaticMounted ? 'true' : 'false'};
            var MONACO_BASE = USE_LOCAL ? '/monaco-vs' : 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.34.1/min';
            window.MonacoEnvironment = {
                getWorkerUrl: function (_moduleId, label) {
                    try { console.log('getWorkerUrl called - label:', label, 'mode:', USE_LOCAL ? 'local' : 'cdn'); } catch(_) {}
                    // Selección de ruta por lenguaje
                    function getLocalWorker(label) {
                        if (label === 'json') return '/jsonWorker.js';
                        if (label === 'css') return '/cssWorker.js';
                        if (label === 'html') return '/htmlWorker.js';
                        if (label === 'typescript' || label === 'javascript') return '/typescriptWorker.js';
                        return '/monaco-worker.js'; // editor por defecto
                    }

                    if (USE_LOCAL) {
                        // Misma-origin: workers especializados
                        return getLocalWorker(label);
                    } else {
                        // CDN: usar blob para establecer baseUrl y cargar workerMain
                        var workerPath = MONACO_BASE + '/vs/base/worker/workerMain.js';
                        try {
                            var code = "self.MonacoEnvironment = { baseUrl: '" + MONACO_BASE + "/' };" +
                                       "try{ importScripts('" + workerPath + "'); }catch(e){ console.error('[Monaco Worker] importScripts failed (cdn):', e); }";
                            return URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
                        } catch (e) {
                            console.warn('Fallo creando worker blob', label, e);
                            var fb = new Blob(["self.MonacoEnvironment = { baseUrl: '" + MONACO_BASE + "/' };" +
                                               "try{ importScripts('" + workerPath + "'); }catch(e){ console.error('[Monaco Worker] importScripts failed (cdn-fallback):', e); }"], { type: 'text/javascript' });
                            return URL.createObjectURL(fb);
                        }
                    }
                }
            };
        })();

        // Detección simple de lenguaje por extensión
        function getLanguageFromFilename(filename) {                                                                                                                                                                                                
            if (!filename) return 'plaintext';
            const ext = filename.toLowerCase().split('.').pop();
            switch (ext) {
                case 'js':
                    return 'javascript';
                case 'json':
                    return 'json';
                case 'html':
                case 'htm':
                    return 'html';
                case 'css':
                    return 'css';
                default:
                    return 'javascript';
            }
        }

        // Configuración
        const config = {
            language: '${language}',
            endpointGet: '${endpointGet}',
            endpointSet: '${endpointSet}',
            endpointFiles: '${endpointGet}'.replace('/load', '/files'), // Endpoint para listar archivos
            filePath: '${filePath}',
            authType: '${authType}',
            basicUser: '${basicUser}',
            basicPass: '${basicPass}',
            authToken: '${authToken}',
            tokenParam: '${tokenParam}'
        };

        // Debug: Mostrar configuración en consola
        console.log('Monaco Editor Config:', config);

        let isDirty = false;
        let editor = null;
        let originalContent = '';
        let changeTimeout = null;
        let currentFilename = ''; // Nombre del archivo actual
        const initialContent = ${JSON.stringify(initialContent)};
        const CHANGE_DEBOUNCE = 500; // 500ms de debounce para actualizar estado

        // Elementos DOM
        const fileSelector = document.getElementById('fileSelector');
        const saveBtn = document.getElementById('saveBtn');
        const reloadBtn = document.getElementById('reloadBtn');
        const status = document.getElementById('status');
        const statusText = document.getElementById('status-text');
        const statusDot = document.querySelector('.status-dot');
        const languageIndicator = document.getElementById('language-indicator');

        // Función para crear headers de autenticación
        function getAuthHeaders() {
            const headers = { "Content-Type": "application/json" };
            
            if (config.authType === 'basic' && config.basicUser && config.basicPass) {
                const credentials = btoa(config.basicUser + ':' + config.basicPass);
                headers['Authorization'] = 'Basic ' + credentials;
            } else if (config.authType === 'bearer' && config.authToken) {
                headers['Authorization'] = 'Bearer ' + config.authToken;
            }
            
            return headers;
        }

        // Función para agregar token a URL si es necesario
        function addTokenToUrl(url) {
            if (config.authType === 'querytoken' && config.authToken) {
                const separator = url.includes('?') ? '&' : '?';
                return url + separator + config.tokenParam + '=' + encodeURIComponent(config.authToken);
            }
            return url;
        }

        // Actualizar estado
        function updateStatus(message, type = 'default') {
            statusText.textContent = message;
            
            // Remover clases existentes
            status.className = '';
            statusDot.className = 'status-dot';
            
            // Aplicar nueva clase y animación según el tipo
            switch(type) {
                case 'error':
                    status.classList.add('error');
                    break;
                case 'success':
                    status.classList.add('success');
                    break;
                case 'loading':
                    status.classList.add('loading');
                    statusDot.classList.add('pulse');
                    break;
                default:
                    // Estado por defecto
                    break;
            }
        }

        // Actualizar título de la página con indicador de cambios
        function updatePageTitle() {
            const baseTitle = 'Monaco Editor' + (currentFilename ? ' - ' + currentFilename : '');
            document.title = isDirty ? '• ' + baseTitle : baseTitle;
        }

        // Detección de lenguaje por extensión

        // Actualizar indicador de lenguaje
        function updateLanguageIndicator(lang) {
            languageIndicator.textContent = lang.toUpperCase();
        }

        // Marcar como modificado con debouncing
        function markAsDirty() {
            if (!isDirty) {
                isDirty = true;
                saveBtn.disabled = false;
                updatePageTitle();
            }
            
            // Debounce: actualizar estado después de un delay
            clearTimeout(changeTimeout);
            changeTimeout = setTimeout(() => {
                if (editor) {
                    const currentContent = editor.getValue();
                    const hasChanges = currentContent !== originalContent;
                    
                    if (hasChanges) {
                        updateStatus('Cambios sin guardar', 'default');
                    } else {
                        // El contenido volvió al original
                        isDirty = false;
                        saveBtn.disabled = true;
                        updatePageTitle();
                        updateStatus('Listo');
                    }
                }
            }, CHANGE_DEBOUNCE);
        }

        // Marcar como guardado
        function markAsSaved() {
            isDirty = false;
            saveBtn.disabled = true;
            updatePageTitle();
            if (editor) {
                originalContent = editor.getValue();
            }
        }

        // Prevenir pérdida de datos al cerrar ventana
        window.addEventListener('beforeunload', function(e) {
            if (isDirty) {
                e.preventDefault();
                e.returnValue = '¿Seguro que deseas salir? Tienes cambios sin guardar.';
                return e.returnValue;
            }
        });

        // Cargar lista de archivos
        async function loadFileList() {
            try {
                console.log('loadFileList() - Iniciando carga de archivos...');
                console.log('Endpoint files:', config.endpointFiles);
                
                updateStatus('Cargando lista de archivos...', 'loading');
                
                const url = addTokenToUrl(config.endpointFiles);
                console.log('URL completa:', url);
                
                const response = await fetch(url, {
                    method: 'GET',
                    headers: getAuthHeaders()
                });
                
                console.log('Response status:', response.status);
                
                if (response.ok) {
                    const data = await response.json();
                    console.log('Archivos recibidos:', data);
                    
                    const files = data.files || data || [];
                    console.log('Archivos a mostrar:', files);
                    
                    // Limpiar selector
                    fileSelector.innerHTML = '<option value="">Seleccionar archivo...</option>';
                    
                    // Agregar archivos
                    files.forEach(file => {
                        const option = document.createElement('option');
                        option.value = file.name || file;
                        option.textContent = file.name || file;
                        fileSelector.appendChild(option);
                    });
                    
                    console.log('Selector actualizado con', files.length, 'archivos');
                    updateStatus('Listo - ' + files.length + ' archivos disponibles');
                } else {
                    const errorText = await response.text();
                    console.error('Error response:', errorText);
                    throw new Error('Error al cargar lista de archivos: ' + response.status);
                }
            } catch (error) {
                console.error('Error cargando lista de archivos:', error);
                updateStatus('Error cargando archivos: ' + error.message, 'error');
            }
        }

        // Cargar contenido desde endpoint o archivo
        async function loadContent(filename = null) {
            if (!filename) {
                // Sin archivo seleccionado, cargar contenido inicial vacío
                if (editor) {
                    // Dejar el editor completamente vacío cuando no hay archivo seleccionado
                    editor.setValue('');
                    originalContent = '';
                    currentFilename = '';
                    isDirty = false;
                    saveBtn.disabled = true;
                    reloadBtn.disabled = true;
                    updatePageTitle();
                    // Establecer lenguaje a texto plano y mostrar 'SIN DEFINIR'
                    const model = editor.getModel();
                    if (model) {
                        monaco.editor.setModelLanguage(model, 'plaintext');
                    }
                    updateLanguageIndicator('sin definir');
                }
                return;
            }

            try {
                updateStatus('Cargando ' + filename + '...', 'loading');
                let content = '';

                if (config.endpointGet) {
                    const url = addTokenToUrl(config.endpointGet + '?filename=' + encodeURIComponent(filename));
                    const response = await fetch(url, {
                        method: 'GET',
                        headers: getAuthHeaders()
                    });
                    
                    if (response.ok) {
                        const data = await response.json();
                        // Respetar contenido vacío
                        if (data && Object.prototype.hasOwnProperty.call(data, 'content')) {
                            content = data.content;
                        } else if (data && Object.prototype.hasOwnProperty.call(data, 'code')) {
                            content = data.code;
                        } else {
                            content = data;
                        }
                        // Asegurar que content sea string
                        if (content == null) content = '';
                        currentFilename = filename;
                        updateStatus('Archivo cargado', 'success');

                        // Establecer contenido antes de cambiar lenguaje y medir diagnósticos
                        if (editor) {
                            editor.setValue(content);
                            originalContent = content;
                            isDirty = false;
                            saveBtn.disabled = true;
                            reloadBtn.disabled = false;
                            updatePageTitle();
                        }
                        
                        // Detectar y cambiar lenguaje por extensión
                        const lang = getLanguageFromFilename(filename);
                        if (editor) {
                            const model = editor.getModel();
                            monaco.editor.setModelLanguage(model, lang);
                            updateLanguageIndicator(lang);
                        }
                        
                        setTimeout(() => {
                            if (!isDirty) updateStatus('Listo');
                        }, 2000);
                    } else {
                        throw new Error('Error al cargar desde endpoint: ' + response.status);
                    }
                } else {
                    updateStatus('Sin endpoint de carga', 'error');
                }

            } catch (error) {
                console.error('Error cargando contenido:', error);
                updateStatus('Error: ' + error.message, 'error');
            }
        }

        // Guardar contenido
        async function saveContent() {
            if (!editor || !currentFilename) return;

            try {
                updateStatus('Guardando ' + currentFilename + '...', 'loading');
                const content = editor.getValue();

                if (config.endpointSet) {
                    const url = addTokenToUrl(config.endpointSet + '?filename=' + encodeURIComponent(currentFilename));
                    const response = await fetch(url, {
                        method: 'POST',
                        headers: getAuthHeaders(),
                        body: JSON.stringify({ 
                            content: content,
                            code: content, // Compatibilidad
                            filename: currentFilename
                        })
                    });

                    if (response.ok) {
                        markAsSaved();
                        updateStatus('Guardado correctamente', 'success');
                        
                        // Limpiar mensaje después de 2 segundos
                        setTimeout(() => {
                            if (!isDirty) updateStatus('Listo');
                        }, 2000);
                    } else {
                        throw new Error('Error al guardar: ' + response.status);
                    }
                } else {
                    updateStatus('Sin endpoint de guardado', 'error');
                }

            } catch (error) {
                console.error('Error guardando:', error);
                updateStatus('Error: ' + error.message, 'error');
            }
        }

        // Configurar Monaco Editor
        (function(){
            var vsPath = '${__monacoStaticMounted ? '/monaco-vs/vs' : 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.34.1/min/vs'}';
            try { console.log('Monaco require.config vs path:', vsPath); } catch(_) {}
            require.config({ paths: { vs: vsPath } });
        })();

        require(['vs/editor/editor.main'], function() {
            // CONFIGURACIÓN DE VALIDACIÓN DE SINTAXIS 
            
            // 1. JAVASCRIPT - Configuración de TypeScript/JavaScript
            monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions({
                noSemanticValidation: false,
                noSyntaxValidation: false,
                diagnosticCodesToIgnore: [
                    2307, // Cannot find module (ignorar errores de imports no resueltos)
                ]
            });

            monaco.languages.typescript.javascriptDefaults.setCompilerOptions({
                target: monaco.languages.typescript.ScriptTarget.ES2020,
                allowNonTsExtensions: true,
                moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
                module: monaco.languages.typescript.ModuleKind.ESNext, // Cambiado para mejor soporte de ES modules
                noLib: false,
                allowJs: true,
                checkJs: true, // Validar variables no definidas y errores semánticos
                noUnusedLocals: false,
                noUnusedParameters: false,
                allowUnreachableCode: true,
                allowUnusedLabels: true,
                skipLibCheck: true // Saltar verificación de librerías
            });

            // 2. HTML - Configuración para validación
            monaco.languages.html.htmlDefaults.setOptions({
                format: {
                    indentInnerHtml: true,
                    preserveNewLines: true
                },
                suggest: {
                    html5: true
                },
                // HABILITAR VALIDACIÓN
                validate: true
            });

            // Crear editor
            editor = monaco.editor.create(document.getElementById('editor'), {
                value: initialContent,
                language: config.language,
                automaticLayout: true,
                minimap: { enabled: true },
                theme: 'vs-dark',
                fontSize: 14,
                lineNumbers: 'on',
                roundedSelection: false,
                scrollBeyondLastLine: false,
                readOnly: false,
                cursorStyle: 'line',
                wordWrap: 'on',
                // Configuración de IntelliSense más estricta
                suggestOnTriggerCharacters: true,
                quickSuggestions: {
                    other: true,
                    comments: false,
                    strings: false // Desactivado en strings para evitar sugerencias incorrectas
                },
                parameterHints: {
                    enabled: true
                },
                // Opciones adicionales para mejorar la validación
                suggest: {
                    showWords: false, // No sugerir palabras del documento
                    showSnippets: true
                }
            });

            // Log de cambios de markers del modelo actual para evidenciar diagnósticos activos
            try {
                monaco.editor.onDidChangeMarkers((uris) => {
                    if (!editor) return;
                    const model = editor.getModel();
                    if (!model) return;
                    if (uris.some(u => String(u) === String(model.uri))) {
                        const markers = monaco.editor.getModelMarkers({ resource: model.uri });
                        console.log('[Markers update]', markers);
                    }
                });
            } catch (_) { /* no-op */ }

            // Eventos del editor
            editor.onDidChangeModelContent(() => {
                markAsDirty();
            });
            // Prefetch de contribuciones de lenguajes una sola vez
            // Precargar contribuciones de lenguajes
            try {
                require([
                    'vs/language/html/monaco.contribution',
                    'vs/language/css/monaco.contribution', 
                    'vs/language/json/monaco.contribution',
                    'vs/language/typescript/monaco.contribution'
                ], function() {
                    console.log('Contribuciones de lenguaje cargadas correctamente');
                    // Configurar opciones de validación aquí para asegurar timing
                    monaco.languages.html.htmlDefaults.setOptions({
                        validate: true
                    });
                });
            } catch (e) {
                console.warn('Error cargando contribuciones:', e);
            }

            // Eventos de selector de archivo
            fileSelector.addEventListener('change', async (e) => {
                const filename = e.target.value;
                
                if (!filename) {
                    loadContent(null); // Limpiar editor
                    return;
                }
                
                if (isDirty) {
                    const confirmed = confirm(
                        '⚠️ Hay cambios no guardados en "' + currentFilename + '".\\n\\n¿Deseas descartarlos y cargar "' + filename + '"?'
                    );
                    if (!confirmed) {
                        // Restaurar selección anterior
                        e.target.value = currentFilename;
                        return;
                    }
                }
                
                await loadContent(filename);
            });

            // Eventos de botones
            saveBtn.addEventListener('click', saveContent);

            reloadBtn.addEventListener('click', async () => {
                if (!currentFilename) return;
                
                if (isDirty) {
                    const confirmed = confirm(
                        '⚠️ Hay cambios no guardados.\\n\\n¿Deseas descartarlos y recargar el contenido?'
                    );
                    if (!confirmed) return;
                }
                await loadContent(currentFilename);
            });

            // Atajos de teclado
            editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KEY_S, saveContent);

            // Inicialización: cargar lista y, si hay archivo inicial, abrirlo automáticamente
            (async function init() {
                try {
                    await loadFileList();
                    const initialFilename = (config.filePath ? config.filePath.split(/[\\/]/).pop() : '');
                    if (initialFilename) {
                        // Seleccionar en el combo si existe; si no, insertarlo
                        const existing = Array.from(fileSelector.options).find(o => o.value === initialFilename);
                        if (existing) {
                            fileSelector.value = initialFilename;
                        } else {
                            const opt = document.createElement('option');
                            opt.value = initialFilename;
                            opt.textContent = initialFilename + ' (fuera de lista)';
                            // Insertar después del placeholder
                            if (fileSelector.firstChild) {
                                fileSelector.insertBefore(opt, fileSelector.firstChild.nextSibling);
                            } else {
                                fileSelector.appendChild(opt);
                            }
                            fileSelector.value = initialFilename;
                        }
                        await loadContent(initialFilename);
                    } else {
                        // Sin archivo inicial, mantener el contenido inicial y limpiar estado
                        await loadContent(null);
                    }
                    updateStatus('Listo');
                } catch (e) {
                    console.error('Error en init:', e);
                    updateStatus('Error inicializando: ' + e.message, 'error');
                }
            })();
        });

        // Manejar errores globales
        window.addEventListener('error', function(e) {
            console.error('Error global:', e.error);
            updateStatus('Error inesperado: ' + e.message, 'error');
        });
    </script>
</body>
</html>`;
        }

        // Manejo de mensajes entrantes
        node.on('input', function(msg) {
            try {
                function resolve(field, autoFn, defaultValue) {
                    if (msg[field] !== undefined && msg[field] !== null && msg[field] !== '') {
                        return msg[field];
                    }
                    if (config[field] !== undefined && config[field] !== null && config[field] !== '') {
                        return config[field];
                    }
                    if (typeof autoFn === 'function') {
                        const v = autoFn();
                        if (v !== undefined && v !== null && v !== '') return v;
                    }
                    return defaultValue;
                }

                // Heurísticas de autenticación si no se definió explícitamente authtype
                function autoDetectAuthType() {
                    // Tomar posibles credenciales
                    const basicUser = msg.basicuser || config.basicuser || '';
                    const basicPass = msg.basicpass || config.basicpass || '';
                    const authToken = msg.authtoken || config.authtoken || '';
                    const tokenParam = msg.tokenParam || config.tokenParam || 'token';
                    // 1) Basic si hay usuario y contraseña
                    if (basicUser && basicPass) return 'basic';
                    // 2) querytoken si hay token y tokenParam distinto de vacío y msg/authtype no indicó bearer
                    if (authToken && (msg.tokenParam || config.tokenParam)) return 'querytoken';
                    // 3) bearer si hay token pero no tokenParam
                    if (authToken) return 'bearer';
                    return 'none';
                }

                const options = {
                    language: resolve('type', () => undefined, ''), // se mapeará abajo; vacío significa sin definir
                    endpointGet: resolve('endpointget', () => undefined, ''),
                    endpointSet: resolve('endpointset', () => undefined, ''),
                    filePath: resolve('pathtocontent', () => undefined, ''),
                    authType: resolve('authtype', autoDetectAuthType, 'none'),
                    basicUser: resolve('basicuser', () => undefined, ''),
                    basicPass: resolve('basicpass', () => undefined, ''),
                    authToken: resolve('authtoken', () => undefined, ''),
                    tokenParam: resolve('tokenParam', () => undefined, 'token'),
                    initialContent: resolve('payload', () => msg.content, '// Escribe tu código aquí...\n')
                };
                // Normalizar lenguaje usando mapa legacy y permitir "sin definir" -> 'plaintext'
                const mappedLang = languageMap[options.language] || options.language;
                options.language = (!mappedLang || mappedLang === 'none') ? 'plaintext' : mappedLang;

                // Si authtype es none pero hay token y un param definido explícito en el mensaje, forzar querytoken
                if (options.authType === 'none' && options.authToken) {
                    if (msg.tokenParam || config.tokenParam) {
                        options.authType = 'querytoken';
                    } else {
                        options.authType = 'bearer';
                    }
                }
                // Si authtype sigue en none pero hay usuario y pass -> basic
                if (options.authType === 'none' && options.basicUser && options.basicPass) {
                    options.authType = 'basic';
                }

                // Si no hay payload inicial pero sí hay archivo en config, leer su contenido para precargar
                if ((msg.payload === undefined && msg.content === undefined) && options.filePath) {
                    try {
                        const fileContent = fs.readFileSync(options.filePath, 'utf8');
                        // Respetar contenido incluso si está vacío
                        options.initialContent = (fileContent != null) ? String(fileContent) : '';
                    } catch (e) {
                        // No bloquear si no se puede leer; mantener placeholder
                        node.warn(`No se pudo leer el archivo inicial: ${options.filePath} - ${e.message}`);
                    }
                }

                // Generar HTML dinámico
                const htmlContent = generateEditorHTML(options);

                // Enviar HTML generado
                msg.payload = htmlContent;
                
                // Información adicional en el mensaje
                msg.editorConfig = {
                    language: options.language,
                    endpoints: {
                        get: options.endpointGet,
                        set: options.endpointSet
                    },
                    authentication: options.authType,
                    filePath: options.filePath
                };

                node.send(msg);
                node.status({fill:"green", shape:"dot", text:"HTML generado"});

            } catch (error) {
                node.error("Error generando editor: " + error.message, msg);
                node.status({fill:"red", shape:"ring", text:"error"});
            }
        });

        // Limpiar al cerrar
        node.on('close', function() {
            node.status({});
        });

        // Estado inicial
        node.status({fill:"blue", shape:"ring", text:"esperando entrada"});
    }

    RED.nodes.registerType("monaco-editor", MonacoEditorNode);
};