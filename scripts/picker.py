"""Category-specific tools. Prices and stock come from the same feed as the basket."""
from html import escape

tools={
    'krasnaya-ikra':('Подбор по вкусу','Какая икра вам подойдёт?',
        'Выберите вкус и упаковку. Покажем банку с самой низкой ценой с такими характеристиками и её цену за 100 г.',
        [('Какой вкус ищете?', [('Мягкий, привычный','горбуши'),('Нежный, с крупным зерном','кеты'),('Яркий, с горчинкой','нерки')]),
         ('Упаковка',[('Любая','any'),('Стекло','стекло'),('Металлическая банка','железная'),('Бугельная банка','бугельная'),('Пластиковая банка','пластик')])]),
    'forel':('Расчёт на ужин','Форель на компанию',
        'Рассчитайте, сколько стейков или филе заказать по весу. Задайте свою порцию сырой рыбы. Шаг покупки — 500 г.',
        [('Разделка',[('Охлаждённый стейк',52),('Охлаждённое филе',63),('Замороженный стейк',51),('Замороженное филе',62)]),
         ('Гостей',range(1,13)),('На человека, г',[150,200,250,300,350])]),
    'kraby':('Расчёт для рецепта','Мясо краба для салата',
        'Пересчитайте рецепт на своё число гостей. Укажите, сколько очищенного крабового мяса требуется на одну порцию. Панцирь в расчёт не входит.',
        [('Порций',range(1,21)),('Мяса на порцию, г',[30,40,50,60,70,80,90,100,120,150,200])]),
    'stejki-i-file':('Расчёт упаковок','Сколько упаковок взять?',
        'Для одного и того же рецепта можно взять стейки в упаковках по 400 г или филе на вес. Посмотрите, какой остаток получится.',
        [('Рыба',[('Стейки марлина',53),('Стейки рыбы-меч',54),('Филе лосося',49),('Филе трески',59)]),
         ('Вес рыбы в рецепте, г',range(100,3100,100))]),
    'zhivaya-ryba':('Расчёт по бюджету','Рыба в пределах бюджета',
        'Найдём самый крупный подходящий размер с учётом верхней границы веса каждой рыбы. Бюджет укажите без доставки.',
        [('Вид рыбы',[('Форель','форель'),('Ленский осётр','осетр'),('Рукал','рукал')]),('Количество рыб',range(1,9)),('Бюджет, BYN',[50,75,100,125,150,200,250,300,400,500,750,1000,1500])])
}

defaults={'forel':[52,4,200],'kraby':[6,70],'stejki-i-file':[53,1000],
          'zhivaya-ryba':['форель',2,150]}

def render(key):
    label,title,lead,fields=tools[key]
    controls=''
    for i,(question,options) in enumerate(fields):
        choices=''
        for option in options:
            text,value=option if isinstance(option,tuple) else (option,option)
            selected=' selected' if key in defaults and value==defaults[key][i] else ''
            choices+=f'<option value="{escape(str(value))}"{selected}>{escape(str(text))}</option>'
        controls+=f'<label>{question}<select>{choices}</select></label>'
    return f"""<section class="market-wrap select-kit" id="picker" data-picker="{key}" aria-labelledby="picker-title" hidden>
       <div><h2 id="picker-title">{title}</h2><p>{lead}</p>
       <div class="kit-fields">{controls}</div></div>
       <div class="kit-result"><img width="160" height="140" alt="" loading="lazy">
         <div aria-live="polite" aria-atomic="true"><h3></h3><p></p><strong></strong></div>
         <div class="kit-actions"><a class="kit-open">О товаре →</a><a href="#delivery-help">Рассчитать доставку ↓</a></div>
       </div></section>"""
