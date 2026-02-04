let rawData = null;
let state = {
    selectedPoints3D: [],
    selectedWeaponsList: [],
    selectedPointsList: [],
    selectedTags: { base: [], append: [], skill: [] }, // 标签视图每类长度控制为1
    vlSelectedType: '',
    vlSelectedPriority: '',
    vlSelectedSort: 'desc',
    vlDisplayMode: 'grid-medium', // 默认中图标
    vlSelectedAttrType: '', // 'append' or 'skill'
    vlSelectedAttrValue: '',
    vlSelectedBaseAttrs: [], // 基础属性，多选最多3
    vtSelectedType: '',
    vtSelectedPriority: '',
    vtSelectedSort: 'desc',
    vtDisplayMode: 'grid-medium', // 默认中图标
    weaponLevels: {} // 武器名称到 {base:1, append:1, skill:1} 的映射
};

const baseOrder = ['主能力值', '敏捷', '力量', '意志', '智识'];
const appendOrder = ['攻击', '生命', '物理', '灼热', '电磁', '寒冷', '自然', '暴击率', '治疗效率', '法术伤害', '源石技艺', '终结技效率'];

document.addEventListener('DOMContentLoaded', () => {
    fetch('data.json')
        .then(response => response.json())
        .then(data => {
            rawData = data;
            initApp();
        })
        .catch(error => console.error('Error loading JSON:', error));
});

function initApp() {
    View3D.init();
    ViewList.init();
    ViewTags.init();
    switchView('view-tags');
}

function getUniqueAttributes(index) {
    const set = new Set();
    rawData["武器"].forEach(w => {
        const key = Object.keys(w.attributes[index])[0];
        if (key !== 'null') set.add(key);
    });
    let attrs = Array.from(set);
    let order = [];
    if (index === 0) order = baseOrder;
    else if (index === 1) order = appendOrder;
    if (order.length > 0) {
        attrs.sort((a, b) => {
            let ia = order.indexOf(a);
            let ib = order.indexOf(b);
            if (ia === -1) ia = order.length + attrs.indexOf(a);
            if (ib === -1) ib = order.length + attrs.indexOf(b);
            return ia - ib;
        });
    } else {
        attrs.sort();
    }
    return attrs;
}

function getUniqueTypes() {
    const set = new Set();
    rawData["武器"].forEach(w => set.add(w.type));
    return Array.from(set).sort();
}

function intersect(arr1, arr2) {
    return arr1.filter(value => arr2.includes(value));
}

function getPriorityColor(priority) {
    switch (priority) {
        case 1:
            return '#ffffff';
        case 2:
            return '#00ff00';
        case 3:
            return '#87ceeb';
        case 4:
            return '#ee82ee';
        case 5:
            return '#ffd700';
        case 6:
            return '#ff0000';
        default:
            return '#e0e0e0';
    }
}

function switchView(viewId) {
    document.querySelectorAll('.view-section').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(el => el.classList.remove('active'));

    const targetView = document.getElementById(viewId);
    if (targetView) {
        targetView.classList.add('active');
    }

    const btnMap = {
        'view-3d': 0,
        'view-list': 1,
        'view-tags': 2
    };
    const activeBtn = document.querySelectorAll('.nav-btn')[btnMap[viewId]];
    if (activeBtn) {
        activeBtn.classList.add('active');
    }

    if (viewId === 'view-3d' && typeof Plotly !== 'undefined') {
        Plotly.relayout('plotly-chart', { autosize: true });
    }
}

function formatValue(val) {
    if (val < 1) {
        return (val * 100).toFixed(1) + '%';
    } else {
        return val;
    }
}

function getAttrValue(sectionName, attrKey, size, level) {
    const sections = rawData[sectionName];
    const section = sections.find(obj => Object.keys(obj)[0] === attrKey);
    if (!section) return '未知';
    const sizes = section[attrKey];
    const sizeObj = sizes.find(s => s.name === size);
    if (!sizeObj) return '未知';
    const val = sizeObj.value[level - 1];
    return formatValue(val);
}

function getSkillContent(skillKey, skillName, level) {
    const sections = rawData["技能属性"];
    const section = sections.find(obj => Object.keys(obj)[0] === skillKey);
    if (!section) return '未知';
    const skills = section[skillKey];
    const skillObj = skills.find(s => s.name === skillName);
    if (!skillObj) return '未知';
    let content = skillObj.content;
    skillObj.variables.forEach(varObj => {
        const val = varObj.values[level - 1];
        const formatted = formatValue(val);
        content = content.replace(new RegExp(`\\{${varObj.key}\\}`, 'g'), formatted);
    });
    return content;
}

const View3D = {
    init: function() {
        this.renderList();
        this.renderChart();
    },

    renderList: function() {
        const container = document.getElementById('v3d-point-list');
        container.innerHTML = '';
        rawData["能量淤积点"].forEach(p => {
            const div = document.createElement('div');
            div.className = 'list-item';
            div.innerText = p.name;

            div.onclick = () => {
                const idx = state.selectedPoints3D.indexOf(p.name);
                if (idx > -1) {
                    state.selectedPoints3D.splice(idx, 1);
                    div.classList.remove('selected-border');
                } else {
                    state.selectedPoints3D.push(p.name);
                    div.classList.add('selected-border');
                }
                this.updateChartFilter();
            };
            container.appendChild(div);
        });
    },

    renderChart: function() {
        const axisX = getUniqueAttributes(0);
        const axisY = getUniqueAttributes(1);
        const axisZ = getUniqueAttributes(2);

        const xVals = [],
            yVals = [],
            zVals = [],
            textVals = [],
            colors = [];

        rawData["武器"].forEach(w => {
            const baseKey = Object.keys(w.attributes[0])[0];
            const appendKey = Object.keys(w.attributes[1])[0];
            const skillKey = Object.keys(w.attributes[2])[0];
            xVals.push(axisX.indexOf(baseKey));
            yVals.push(appendKey === 'null' ? -1 : axisY.indexOf(appendKey));
            zVals.push(axisZ.indexOf(skillKey));
            textVals.push(w.name);
            colors.push(getPriorityColor(w.priority));
        });

        const data = [{
            x: xVals,
            y: yVals,
            z: zVals,
            mode: 'markers+text',
            type: 'scatter3d',
            text: textVals,
            textposition: 'top center',
            hoverinfo: 'text',
            marker: { size: 5, color: colors, opacity: 0.8 }
        }];

        const layout = {
            margin: { l: 0, r: 0, b: 0, t: 0 },
            paper_bgcolor: 'rgba(0,0,0,0)',
            plot_bgcolor: 'rgba(0,0,0,0)',
            scene: {
                xaxis: { title: '基础属性', tickvals: axisX.map((_, i) => i), ticktext: axisX, tickfont: { size: 10, color: '#aaa' } },
                yaxis: { title: '附加属性', tickvals: axisY.map((_, i) => i), ticktext: axisY, tickfont: { size: 10, color: '#aaa' } },
                zaxis: { title: '技能属性', tickvals: axisZ.map((_, i) => i), ticktext: axisZ, tickfont: { size: 10, color: '#aaa' } },
                aspectmode: 'cube'
            },
            font: { color: '#e0e0e0' }
        };

        Plotly.newPlot('plotly-chart', data, layout, { responsive: true });

        document.getElementById('plotly-chart').on('plotly_click', (data) => {
            const index = data.points[0].pointNumber;
            const weapon = rawData["武器"][index];
            this.showWeaponDetail(weapon);
        });
    },

    updateChartFilter: function() {
        let validAppend = null;
        let validSkill = null;

        if (state.selectedPoints3D.length > 0) {
            const selectedPointsObj = rawData["能量淤积点"].filter(p => state.selectedPoints3D.includes(p.name));
            validAppend = selectedPointsObj[0].append;
            validSkill = selectedPointsObj[0].attributes;
            for (let i = 1; i < selectedPointsObj.length; i++) {
                validAppend = intersect(validAppend, selectedPointsObj[i].append);
                validSkill = intersect(validSkill, selectedPointsObj[i].attributes);
            }
        }

        const baseColors = rawData["武器"].map(w => getPriorityColor(w.priority));

        const updateColors = rawData["武器"].map((w, idx) => {
            if (state.selectedPoints3D.length === 0) return baseColors[idx];
            const appendKey = Object.keys(w.attributes[1])[0];
            const skillKey = Object.keys(w.attributes[2])[0];
            const appendMatch = (appendKey === 'null' || validAppend.includes(appendKey));
            const skillMatch = validSkill.includes(skillKey);
            return (appendMatch && skillMatch) ? baseColors[idx] : 'rgba(255, 255, 255, 0.1)';
        });

        const updateSizes = rawData["武器"].map(w => {
            if (state.selectedPoints3D.length === 0) return 5;
            const appendKey = Object.keys(w.attributes[1])[0];
            const skillKey = Object.keys(w.attributes[2])[0];
            const appendMatch = (appendKey === 'null' || validAppend.includes(appendKey));
            const skillMatch = validSkill.includes(skillKey);
            return (appendMatch && skillMatch) ? 8 : 2;
        });

        Plotly.restyle('plotly-chart', { 'marker.color': [updateColors], 'marker.size': [updateSizes] });
    },

    showWeaponDetail: function(weapon) {
        const baseKey = Object.keys(weapon.attributes[0])[0];
        const baseSize = weapon.attributes[0][baseKey];
        const appendKey = Object.keys(weapon.attributes[1])[0];
        const appendSize = weapon.attributes[1][appendKey];
        const skillKey = Object.keys(weapon.attributes[2])[0];
        const skillName = weapon.attributes[2][skillKey];
        const div = document.getElementById('v3d-weapon-detail');
        div.innerHTML = `
            <strong>${weapon.name}</strong><br>
            类型: ${weapon.type}<br>
            优先级: ${weapon.priority}<br>
            基础: ${baseKey} (${baseSize})<br>
            附加: ${appendKey === 'null' ? '无' : appendKey + ' (' + appendSize + ')'}<br>
            技能: ${skillKey} (${skillName})
        `;
    }
};

const ViewList = {
    init: function() {
        if (rawData) {
            this.renderFilters();
            this.renderWeaponList();
            this.renderPointList();
            this.updateFilters();
            document.getElementById('vl-clear-weapons').onclick = () => {
                state.selectedWeaponsList = [];
                state.weaponLevels = {};
                this.renderWeaponList();
                this.renderCenterInfo();
                this.renderPointList();
            };
        }
    },

    renderFilters: function() {
        const types = getUniqueTypes();
        const typeSelect = document.getElementById('vl-type-filter');
        types.forEach(t => {
            const option = document.createElement('option');
            option.value = t;
            option.text = t;
            typeSelect.appendChild(option);
        });
    },

    updateFilters: function() {
        const typeFilter = document.getElementById('vl-type-filter').value;
        const priorityFilter = document.getElementById('vl-priority-filter').value;
        state.vlSelectedType = typeFilter;
        if (['asc', 'desc'].includes(priorityFilter)) {
            state.vlSelectedSort = priorityFilter;
            state.vlSelectedPriority = '';
        } else {
            state.vlSelectedSort = '';
            state.vlSelectedPriority = priorityFilter;
        }
        this.renderWeaponList();
    },

    updateDisplayMode: function() {
        state.vlDisplayMode = document.getElementById('vl-display-mode').value;
        this.renderWeaponList();
    },

    renderWeaponList: function() {
        const container = document.getElementById('vl-weapon-list');
        container.innerHTML = '';
        container.className = 'scroll-list ' + state.vlDisplayMode;

        let listWithStatus = rawData["武器"].map(w => {
            let matchCount = -1;
            if (state.selectedPointsList.length > 0) {
                let maxMatch = 0;
                state.selectedPointsList.forEach(pName => {
                    const p = rawData["能量淤积点"].find(x => x.name === pName);
                    const appendKey = Object.keys(w.attributes[1])[0];
                    const skillKey = Object.keys(w.attributes[2])[0];
                    let localMatch = 0;
                    const appendMatch = (appendKey === 'null' || p.append.includes(appendKey));
                    const skillMatch = p.attributes.includes(skillKey);
                    if (appendMatch) localMatch++;
                    if (skillMatch) localMatch++;
                    if (localMatch > maxMatch) maxMatch = localMatch;
                });
                matchCount = maxMatch;
            }
            return { data: w, match: matchCount };
        });

        listWithStatus.sort((a, b) => {
            if (b.match !== a.match) return b.match - a.match;

            let aAttrMatch = state.vlSelectedBaseAttrs.filter(attr => Object.keys(a.data.attributes[0])[0] === attr).length;
            let bAttrMatch = state.vlSelectedBaseAttrs.filter(attr => Object.keys(b.data.attributes[0])[0] === attr).length;
            if (state.vlSelectedAttrType === 'append' && Object.keys(a.data.attributes[1])[0] === state.vlSelectedAttrValue) aAttrMatch += 1;
            if (state.vlSelectedAttrType === 'skill' && Object.keys(a.data.attributes[2])[0] === state.vlSelectedAttrValue) aAttrMatch += 1;
            if (state.vlSelectedAttrType === 'append' && Object.keys(b.data.attributes[1])[0] === state.vlSelectedAttrValue) bAttrMatch += 1;
            if (state.vlSelectedAttrType === 'skill' && Object.keys(b.data.attributes[2])[0] === state.vlSelectedAttrValue) bAttrMatch += 1;
            if (bAttrMatch !== aAttrMatch) return bAttrMatch - aAttrMatch;

            let aTypeMatch = state.vlSelectedType ? (a.data.type === state.vlSelectedType ? 1 : 0) : 0;
            let bTypeMatch = state.vlSelectedType ? (b.data.type === state.vlSelectedType ? 1 : 0) : 0;
            if (bTypeMatch !== aTypeMatch) return bTypeMatch - aTypeMatch;

            if (state.vlSelectedPriority) {
                let pri = parseInt(state.vlSelectedPriority);
                let aPriMatch = a.data.priority === pri ? 1 : 0;
                let bPriMatch = b.data.priority === pri ? 1 : 0;
                if (bPriMatch !== aPriMatch) return bPriMatch - aPriMatch;
            } else if (state.vlSelectedSort === 'asc') {
                return a.data.priority - b.data.priority;
            } else if (state.vlSelectedSort === 'desc') {
                return b.data.priority - a.data.priority;
            }

            return b.data.priority - a.data.priority;
        });

        listWithStatus.forEach(item => {
            const div = document.createElement('div');
            let colorClass = '';
            if (item.match === 2) colorClass = 'bg-green';
            else if (item.match === 1) colorClass = 'bg-yellow';
            else if (item.match === 0) colorClass = 'bg-red';

            let highlightClass = '';
            if (state.vlSelectedType && item.data.type === state.vlSelectedType) {
                highlightClass = 'highlighted';
            } else if (state.vlSelectedPriority && item.data.priority === parseInt(state.vlSelectedPriority)) {
                highlightClass = 'highlighted';
            }

            div.className = `list-item ${colorClass} ${highlightClass}`;

            if (state.vlDisplayMode.startsWith('grid')) {
                const upperRow = document.createElement('div');
                upperRow.className = 'upper-row grid-layout';

                const img = document.createElement('img');
                img.src = `image/${item.data.name}.png`;
                img.alt = item.data.name;
                upperRow.appendChild(img);

                const nameDiv = document.createElement('div');
                nameDiv.className = 'weapon-name-div';
                nameDiv.innerHTML = `<span class="weapon-name" style="color: ${getPriorityColor(item.data.priority)};">${item.data.name}</span>`;
                upperRow.appendChild(nameDiv);

                const infoSpan = document.createElement('span');
                infoSpan.className = 'item-info';
                const baseKey = Object.keys(item.data.attributes[0])[0];
                const appendKey = Object.keys(item.data.attributes[1])[0];
                const skillKey = Object.keys(item.data.attributes[2])[0];
                let attrHtml = [
                    `<span ${state.vlSelectedBaseAttrs.includes(baseKey) ? 'style="background-color: var(--accent); color: white; padding: 2px 4px; border-radius: 4px;"' : ''}>${baseKey}</span>`,
                    `<span ${(state.vlSelectedAttrType === 'append' && appendKey === state.vlSelectedAttrValue) ? 'style="background-color: var(--accent); color: white; padding: 2px 4px; border-radius: 4px;"' : ''}>${appendKey === 'null' ? 'null' : appendKey}</span>`,
                    `<span ${(state.vlSelectedAttrType === 'skill' && skillKey === state.vlSelectedAttrValue) ? 'style="background-color: var(--accent); color: white; padding: 2px 4px; border-radius: 4px;"' : ''}>${skillKey}</span>`
                ].join(', ');
                infoSpan.innerHTML = `<small style="color:#ddd">[${attrHtml}]</small>`;
                upperRow.appendChild(infoSpan);

                div.appendChild(upperRow);
            } else if (state.vlDisplayMode === 'list') {
                const upperRow = document.createElement('div');
                upperRow.className = 'upper-row list-layout';

                const leftBlock = document.createElement('div');
                leftBlock.className = 'left-block';

                const img = document.createElement('img');
                img.src = `image/${item.data.name}.png`;
                img.alt = item.data.name;
                leftBlock.appendChild(img);

                const nameDiv = document.createElement('div');
                nameDiv.className = 'weapon-name-div';
                nameDiv.innerHTML = `<span class="weapon-name" style="color: ${getPriorityColor(item.data.priority)};">${item.data.name}</span>`;
                leftBlock.appendChild(nameDiv);

                upperRow.appendChild(leftBlock);

                const infoSpan = document.createElement('span');
                infoSpan.className = 'item-info';
                const baseKey = Object.keys(item.data.attributes[0])[0];
                const appendKey = Object.keys(item.data.attributes[1])[0];
                const skillKey = Object.keys(item.data.attributes[2])[0];
                let attrHtml = [
                    `<span ${state.vlSelectedBaseAttrs.includes(baseKey) ? 'style="background-color: var(--accent); color: white; padding: 2px 4px; border-radius: 4px;"' : ''}>${baseKey}</span>`,
                    `<span ${(state.vlSelectedAttrType === 'append' && appendKey === state.vlSelectedAttrValue) ? 'style="background-color: var(--accent); color: white; padding: 2px 4px; border-radius: 4px;"' : ''}>${appendKey === 'null' ? 'null' : appendKey}</span>`,
                    `<span ${(state.vlSelectedAttrType === 'skill' && skillKey === state.vlSelectedAttrValue) ? 'style="background-color: var(--accent); color: white; padding: 2px 4px; border-radius: 4px;"' : ''}>${skillKey}</span>`
                ].join(', ');
                infoSpan.innerHTML = `<small style="color:#ddd">[${attrHtml}]</small>`;
                upperRow.appendChild(infoSpan);

                div.appendChild(upperRow);
            }

            if (state.selectedWeaponsList.some(w => w.name === item.data.name)) {
                div.classList.add('selected-border');
            }

            div.onclick = () => {
                const idx = state.selectedWeaponsList.findIndex(w => w.name === item.data.name);
                if (idx > -1) {
                    state.selectedWeaponsList.splice(idx, 1);
                    delete state.weaponLevels[item.data.name];
                    div.classList.remove('selected-border');
                } else {
                    state.selectedWeaponsList.push(item.data);
                    state.weaponLevels[item.data.name] = { base: 1, append: 1, skill: 1 };
                    div.classList.add('selected-border');
                }
                this.renderCenterInfo();
                this.renderPointList();
            };
            container.appendChild(div);
        });
    },

    renderPointList: function() {
        const container = document.getElementById('vl-point-list');
        container.innerHTML = '';

        const listWithStatus = rawData["能量淤积点"].map(p => {
            let matchCount = -1;
            if (state.selectedWeaponsList.length > 0) {
                let allFull = true;
                let allCovered = true;
                state.selectedWeaponsList.forEach(w => {
                    const appendKey = Object.keys(w.attributes[1])[0];
                    const skillKey = Object.keys(w.attributes[2])[0];
                    const appendMatch = (appendKey === 'null' || p.append.includes(appendKey));
                    const skillMatch = p.attributes.includes(skillKey);
                    const localMatch = (appendMatch ? 1 : 0) + (skillMatch ? 1 : 0);
                    if (localMatch < 2) allFull = false;
                    if (localMatch === 0) allCovered = false;
                });
                if (!allCovered) matchCount = 0;
                else if (allFull) matchCount = 2;
                else matchCount = 1;
            }
            return { data: p, match: matchCount };
        });

        listWithStatus.sort((a, b) => b.match - a.match);

        listWithStatus.forEach(item => {
            const div = document.createElement('div');
            let colorClass = '';
            if (item.match === 2) colorClass = 'bg-green';
            else if (item.match === 1) colorClass = 'bg-yellow';
            else if (item.match === 0) colorClass = 'bg-red';

            div.className = `list-item ${colorClass}`;
            div.innerText = item.data.name;

            if (state.selectedPointsList.includes(item.data.name)) {
                div.classList.add('selected-border');
            }

            div.onclick = () => {
                if (state.selectedPointsList.includes(item.data.name)) {
                    state.selectedPointsList = [];
                    state.vlSelectedAttrType = '';
                    state.vlSelectedAttrValue = '';
                    state.vlSelectedBaseAttrs = [];
                } else {
                    state.selectedPointsList = [item.data.name];
                    state.vlSelectedAttrType = '';
                    state.vlSelectedAttrValue = '';
                    state.vlSelectedBaseAttrs = [];
                }

                this.renderCenterInfo();
                this.renderWeaponList();
                this.renderPointList();
            };

            container.appendChild(div);
        });
    },

    renderCenterInfo: function() {
        const wInfo = document.getElementById('vl-weapon-info');
        wInfo.innerHTML = '';
        state.selectedWeaponsList.forEach(w => {
            const levels = state.weaponLevels[w.name] || { base: 1, append: 1, skill: 1 };
            const card = document.createElement('div');
            card.className = 'weapon-card';

            const left = document.createElement('div');
            left.className = 'card-left';
            const img = document.createElement('img');
            img.src = `image/${w.name}.png`;
            img.alt = w.name;
            left.appendChild(img);
            const nameSpan = document.createElement('span');
            nameSpan.className = 'weapon-name';
            nameSpan.style.color = getPriorityColor(w.priority);
            nameSpan.innerText = w.name;
            left.appendChild(nameSpan);
            card.appendChild(left);

            const right = document.createElement('div');
            right.className = 'card-right';

            // 基础属性滑动条
            const baseSliderContainer = document.createElement('div');
            baseSliderContainer.className = 'slider-container';
            const baseLabel = document.createElement('label');
            baseLabel.innerText = '基础等级:';
            baseSliderContainer.appendChild(baseLabel);
            const baseSlider = document.createElement('input');
            baseSlider.type = 'range';
            baseSlider.min = 1;
            baseSlider.max = 9;
            baseSlider.value = levels.base;
            baseSliderContainer.appendChild(baseSlider);
            const baseDisplay = document.createElement('span');
            baseDisplay.innerText = levels.base;
            baseSliderContainer.appendChild(baseDisplay);
            right.appendChild(baseSliderContainer);

            const baseKey = Object.keys(w.attributes[0])[0];
            const baseSize = w.attributes[0][baseKey];
            const baseSection = document.createElement('div');
            baseSection.className = 'attr-section';
            baseSection.innerHTML = `基础属性: ${baseKey} (${baseSize}): ${getAttrValue("基础属性", baseKey, baseSize, levels.base)}`;
            right.appendChild(baseSection);

            baseSlider.oninput = () => {
                const newLevel = parseInt(baseSlider.value);
                state.weaponLevels[w.name].base = newLevel;
                baseDisplay.innerText = newLevel;
                baseSection.innerHTML = `基础属性: ${baseKey} (${baseSize}): ${getAttrValue("基础属性", baseKey, baseSize, newLevel)}`;
            };

            // 附加属性滑动条
            const appendKey = Object.keys(w.attributes[1])[0];
            let appendSection;
            if (appendKey !== 'null') {
                const appendSliderContainer = document.createElement('div');
                appendSliderContainer.className = 'slider-container';
                const appendLabel = document.createElement('label');
                appendLabel.innerText = '附加等级:';
                appendSliderContainer.appendChild(appendLabel);
                const appendSlider = document.createElement('input');
                appendSlider.type = 'range';
                appendSlider.min = 1;
                appendSlider.max = 9;
                appendSlider.value = levels.append;
                appendSliderContainer.appendChild(appendSlider);
                const appendDisplay = document.createElement('span');
                appendDisplay.innerText = levels.append;
                appendSliderContainer.appendChild(appendDisplay);
                right.appendChild(appendSliderContainer);

                const appendSize = w.attributes[1][appendKey];
                appendSection = document.createElement('div');
                appendSection.className = 'attr-section';
                appendSection.innerHTML = `附加属性: ${appendKey} (${appendSize}): ${getAttrValue("附加属性", appendKey, appendSize, levels.append)}`;
                right.appendChild(appendSection);

                appendSlider.oninput = () => {
                    const newLevel = parseInt(appendSlider.value);
                    state.weaponLevels[w.name].append = newLevel;
                    appendDisplay.innerText = newLevel;
                    appendSection.innerHTML = `附加属性: ${appendKey} (${appendSize}): ${getAttrValue("附加属性", appendKey, appendSize, newLevel)}`;
                };
            } else {
                appendSection = document.createElement('div');
                appendSection.className = 'attr-section';
                appendSection.innerHTML = '附加属性: 无';
                right.appendChild(appendSection);
            }

            // 技能属性滑动条
            const skillSliderContainer = document.createElement('div');
            skillSliderContainer.className = 'slider-container';
            const skillLabel = document.createElement('label');
            skillLabel.innerText = '技能等级:';
            skillSliderContainer.appendChild(skillLabel);
            const skillSlider = document.createElement('input');
            skillSlider.type = 'range';
            skillSlider.min = 1;
            skillSlider.max = 9;
            skillSlider.value = levels.skill;
            skillSliderContainer.appendChild(skillSlider);
            const skillDisplay = document.createElement('span');
            skillDisplay.innerText = levels.skill;
            skillSliderContainer.appendChild(skillDisplay);
            right.appendChild(skillSliderContainer);

            const skillKey = Object.keys(w.attributes[2])[0];
            const skillName = w.attributes[2][skillKey];
            const skillSection = document.createElement('div');
            skillSection.className = 'attr-section';
            skillSection.innerHTML = `技能属性: ${skillKey}: ${skillName}<p>${getSkillContent(skillKey, skillName, levels.skill)}</p>`;
            right.appendChild(skillSection);

            skillSlider.oninput = () => {
                const newLevel = parseInt(skillSlider.value);
                state.weaponLevels[w.name].skill = newLevel;
                skillDisplay.innerText = newLevel;
                skillSection.innerHTML = `技能属性: ${skillKey}: ${skillName}<p>${getSkillContent(skillKey, skillName, newLevel)}</p>`;
            };

            card.appendChild(right);
            wInfo.appendChild(card);
        });

        const pInfo = document.getElementById('vl-point-info');
        pInfo.innerHTML = '';

        state.selectedPointsList.forEach(pName => {
            const p = rawData["能量淤积点"].find(x => x.name === pName);

            const pointDiv = document.createElement('div');
            pointDiv.style.marginBottom = '8px';

            const strong = document.createElement('strong');
            strong.innerText = p.name;
            pointDiv.appendChild(strong);
            pointDiv.appendChild(document.createElement('br'));

            const baseSmall = document.createElement('small');
            baseSmall.innerText = '基础属性:';
            pointDiv.appendChild(baseSmall);

            const baseContainer = document.createElement('div');
            baseContainer.className = 'tag-container';

            baseOrder.forEach(text => {
                const tag = this.createAttrTag(text, 'base');
                baseContainer.appendChild(tag);
            });
            pointDiv.appendChild(baseContainer);

            const appendSmall = document.createElement('small');
            appendSmall.innerText = '附加属性:';
            pointDiv.appendChild(appendSmall);

            const appendContainer = document.createElement('div');
            appendContainer.className = 'tag-container';

            p.append.forEach(text => {
                const tag = this.createAttrTag(text, 'append');
                appendContainer.appendChild(tag);
            });
            pointDiv.appendChild(appendContainer);

            const skillSmall = document.createElement('small');
            skillSmall.innerText = '技能属性:';
            pointDiv.appendChild(skillSmall);

            const skillContainer = document.createElement('div');
            skillContainer.className = 'tag-container';

            p.attributes.forEach(text => {
                const tag = this.createAttrTag(text, 'skill');
                skillContainer.appendChild(tag);
            });
            pointDiv.appendChild(skillContainer);

            // 属性选择推荐
            const recommendH4 = document.createElement('h4');
            recommendH4.innerText = '属性选择推荐';
            pointDiv.appendChild(recommendH4);

            const recommendDiv = document.createElement('div');
            recommendDiv.className = 'recommend-list';
            const sixStars = rawData["武器"].filter(w => w.priority === 6);
            const baseAll = baseOrder;
            const baseCombos = this.combinations(baseAll, 3);
            let maxCover = 0;
            let bestCombos = [];
            baseCombos.forEach(baseCombo => {
                // 对于每个附加属性
                p.append.forEach(app => {
                    let count = 0;
                    sixStars.forEach(w => {
                        const wBase = Object.keys(w.attributes[0])[0];
                        const wApp = Object.keys(w.attributes[1])[0];
                        const wSk = Object.keys(w.attributes[2])[0];
                        if (baseCombo.includes(wBase) && wApp === app && p.attributes.includes(wSk)) {
                            count++;
                        }
                    });
                    if (count > maxCover) {
                        maxCover = count;
                        bestCombos = [{ bases: baseCombo, attr: app, type: '附加', count }];
                    } else if (count === maxCover) {
                        bestCombos.push({ bases: baseCombo, attr: app, type: '附加', count });
                    }
                });
                // 对于每个技能属性
                p.attributes.forEach(sk => {
                    let count = 0;
                    sixStars.forEach(w => {
                        const wBase = Object.keys(w.attributes[0])[0];
                        const wApp = Object.keys(w.attributes[1])[0];
                        const wSk = Object.keys(w.attributes[2])[0];
                        if (baseCombo.includes(wBase) && wSk === sk && (wApp === 'null' || p.append.includes(wApp))) {
                            count++;
                        }
                    });
                    if (count > maxCover) {
                        maxCover = count;
                        bestCombos = [{ bases: baseCombo, attr: sk, type: '技能', count }];
                    } else if (count === maxCover) {
                        bestCombos.push({ bases: baseCombo, attr: sk, type: '技能', count });
                    }
                });
            });

            bestCombos.forEach(combo => {
                const item = document.createElement('div');
                item.className = 'recommend-item';
                item.innerText = `基础: ${combo.bases.join(', ')} ${combo.type}: ${combo.attr} 覆盖: ${combo.count}`;
                recommendDiv.appendChild(item);
            });

            pointDiv.appendChild(recommendDiv);

            pInfo.appendChild(pointDiv);
        });
    },

    createAttrTag: function(text, type) {
        const div = document.createElement('div');
        div.className = 'tag';
        div.innerText = text;
        div.dataset.value = text;
        div.dataset.type = type;

        if (type === 'base') {
            if (state.vlSelectedBaseAttrs.includes(text)) {
                div.classList.add('selected-border');
            }
        } else {
            if (state.vlSelectedAttrValue === text && state.vlSelectedAttrType === type) {
                div.classList.add('selected-border');
            }
        }

        div.onclick = () => {
            if (type === 'base') {
                const idx = state.vlSelectedBaseAttrs.indexOf(text);
                if (idx > -1) {
                    state.vlSelectedBaseAttrs.splice(idx, 1);
                } else if (state.vlSelectedBaseAttrs.length < 3) {
                    state.vlSelectedBaseAttrs.push(text);
                }
            } else {
                if (state.vlSelectedAttrValue === text && state.vlSelectedAttrType === type) {
                    state.vlSelectedAttrType = '';
                    state.vlSelectedAttrValue = '';
                } else {
                    state.vlSelectedAttrType = type;
                    state.vlSelectedAttrValue = text;
                }
            }
            this.renderCenterInfo();
            this.renderWeaponList();
        };
        return div;
    },

    combinations: function(arr, k) {
        const res = [];

        function comb(temp, start) {
            if (temp.length === k) {
                res.push([...temp]);
                return;
            }
            for (let i = start; i < arr.length; i++) {
                temp.push(arr[i]);
                comb(temp, i + 1);
                temp.pop();
            }
        }
        comb([], 0);
        return res;
    }
};

const ViewTags = {
    init: function() {
        if (rawData) {
            this.renderTags();
            this.renderFilters();
            this.updateResults();
            this.updateFilters();
        }
    },

    renderFilters: function() {
        const types = getUniqueTypes();
        const typeSelect = document.getElementById('vt-type-filter');
        types.forEach(t => {
            const option = document.createElement('option');
            option.value = t;
            option.text = t;
            typeSelect.appendChild(option);
        });
    },

    updateFilters: function() {
        const typeFilter = document.getElementById('vt-type-filter').value;
        const priorityFilter = document.getElementById('vt-priority-filter').value;
        state.vtSelectedType = typeFilter;
        if (['asc', 'desc'].includes(priorityFilter)) {
            state.vtSelectedSort = priorityFilter;
            state.vtSelectedPriority = '';
        } else {
            state.vtSelectedSort = '';
            state.vtSelectedPriority = priorityFilter;
        }
        this.updateResults();
    },

    updateDisplayMode: function() {
        state.vtDisplayMode = document.getElementById('vt-display-mode').value;
        this.updateResults();
    },

    renderTags: function() {
        const createTag = (text, type) => {
            const div = document.createElement('div');
            div.className = 'tag';
            div.innerText = text;
            div.dataset.value = text;
            div.dataset.type = type;

            div.onclick = () => {
                const currentSelected = state.selectedTags[type];

                if (currentSelected.includes(text)) {
                    state.selectedTags[type] = [];
                    div.classList.remove('selected-border');
                } else {
                    state.selectedTags[type] = [text];

                    const siblingTags = div.parentElement.querySelectorAll('.tag');
                    siblingTags.forEach(t => t.classList.remove('selected-border'));

                    div.classList.add('selected-border');
                }

                this.updateResults();
            };
            return div;
        };

        const baseTags = getUniqueAttributes(0);
        const appendTags = getUniqueAttributes(1);
        const skillTags = getUniqueAttributes(2);

        const cBase = document.getElementById('vt-tags-base');
        const cAppend = document.getElementById('vt-tags-append');
        const cSkill = document.getElementById('vt-tags-skill');

        cBase.innerHTML = '';
        cAppend.innerHTML = '';
        cSkill.innerHTML = '';

        baseTags.forEach(t => cBase.appendChild(createTag(t, 'base')));
        appendTags.forEach(t => cAppend.appendChild(createTag(t, 'append')));
        skillTags.forEach(t => cSkill.appendChild(createTag(t, 'skill')));
    },

    updateResults: function() {
        const weaponContainer = document.getElementById('vt-weapon-result');
        weaponContainer.innerHTML = '';
        weaponContainer.className = 'result-list ' + state.vtDisplayMode;

        let wList = rawData["武器"].map(w => {
            let matches = 0;
            const baseKey = Object.keys(w.attributes[0])[0];
            const appendKey = Object.keys(w.attributes[1])[0];
            const skillKey = Object.keys(w.attributes[2])[0];
            const hasBase = state.selectedTags.base.includes(baseKey);
            const hasAppend = state.selectedTags.append.includes(appendKey);
            const hasSkill = state.selectedTags.skill.includes(skillKey);

            if (hasBase) matches++;
            if (hasAppend && appendKey !== 'null') matches++;
            if (hasSkill) matches++;

            return { w, matches };
        });

        wList.sort((a, b) => {
            if (b.matches !== a.matches) return b.matches - a.matches;

            let aTypeMatch = state.vtSelectedType ? (a.w.type === state.vtSelectedType ? 1 : 0) : 0;
            let bTypeMatch = state.vtSelectedType ? (b.w.type === state.vtSelectedType ? 1 : 0) : 0;
            if (bTypeMatch !== aTypeMatch) return bTypeMatch - aTypeMatch;

            if (state.vtSelectedPriority) {
                let pri = parseInt(state.vtSelectedPriority);
                let aPriMatch = a.w.priority === pri ? 1 : 0;
                let bPriMatch = b.w.priority === pri ? 1 : 0;
                if (bPriMatch !== aPriMatch) return bPriMatch - aPriMatch;
            } else if (state.vtSelectedSort === 'asc') {
                return a.w.priority - b.w.priority;
            } else if (state.vtSelectedSort === 'desc') {
                return b.w.priority - a.w.priority;
            }

            return b.w.priority - a.w.priority;
        });

        wList.forEach(item => {
            const div = document.createElement('div');
            let cls = 'bg-red';
            if (item.matches === 3) cls = 'bg-green';
            else if (item.matches === 2) cls = 'bg-yellow';
            else if (item.matches === 1) cls = 'bg-orange';

            let highlightClass = '';
            if (state.vtSelectedType && item.w.type === state.vtSelectedType) {
                highlightClass = 'highlighted';
            } else if (state.vtSelectedPriority && item.w.priority === parseInt(state.vtSelectedPriority)) {
                highlightClass = 'highlighted';
            }

            div.className = `result-item ${cls} ${highlightClass}`;

            if (state.vtDisplayMode.startsWith('grid')) {
                const upperRow = document.createElement('div');
                upperRow.className = 'upper-row grid-layout';

                const img = document.createElement('img');
                img.src = `image/${item.w.name}.png`;
                img.alt = item.w.name;
                upperRow.appendChild(img);

                const nameDiv = document.createElement('div');
                nameDiv.className = 'weapon-name-div';
                nameDiv.innerHTML = `<span class="weapon-name" style="color: ${getPriorityColor(item.w.priority)};">${item.w.name}</span>`;
                upperRow.appendChild(nameDiv);

                const infoSpan = document.createElement('span');
                infoSpan.className = 'item-info';
                infoSpan.innerText = `(${item.matches} matches)`;
                upperRow.appendChild(infoSpan);

                div.appendChild(upperRow);
            } else if (state.vtDisplayMode === 'list') {
                const upperRow = document.createElement('div');
                upperRow.className = 'upper-row list-layout';

                const leftBlock = document.createElement('div');
                leftBlock.className = 'left-block';

                const img = document.createElement('img');
                img.src = `image/${item.w.name}.png`;
                img.alt = item.w.name;
                leftBlock.appendChild(img);

                const nameDiv = document.createElement('div');
                nameDiv.className = 'weapon-name-div';
                nameDiv.innerHTML = `<span class="weapon-name" style="color: ${getPriorityColor(item.w.priority)};">${item.w.name}</span>`;
                leftBlock.appendChild(nameDiv);

                upperRow.appendChild(leftBlock);

                const infoSpan = document.createElement('span');
                infoSpan.className = 'item-info';
                infoSpan.innerText = `(${item.matches} matches)`;
                upperRow.appendChild(infoSpan);

                div.appendChild(upperRow);
            }

            weaponContainer.appendChild(div);
        });

        const pointContainer = document.getElementById('vt-point-result');
        pointContainer.innerHTML = '';

        const pList = rawData["能量淤积点"].map(p => {
            let matches = 0;
            let appendSatisfied = false;
            let skillSatisfied = false;

            if (state.selectedTags.append.length > 0) {
                if (p.append.includes(state.selectedTags.append[0])) appendSatisfied = true;
            }
            if (state.selectedTags.skill.length > 0) {
                if (p.attributes.includes(state.selectedTags.skill[0])) skillSatisfied = true;
            }

            if (appendSatisfied) matches++;
            if (skillSatisfied) matches++;

            return { p, matches };
        });

        pList.sort((a, b) => b.matches - a.matches);

        pList.forEach(item => {
            const div = document.createElement('div');
            let cls = 'bg-red';
            if (item.matches === 2) cls = 'bg-green';
            else if (item.matches === 1) cls = 'bg-yellow';

            div.className = `result-item ${cls}`;
            div.innerText = `${item.p.name} (${item.matches} matches)`;
            pointContainer.appendChild(div);
        });
    }
};