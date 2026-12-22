'use strict';

/**
 * Agent 剧本库：Excel 公式与清洗、SQL 统计、指标口径、报表自动化（第 1 批）。
 * 紧凑行格式：[id, title, triggers, examples, reasoning, answer, variants?, weight?, toolCalls?, files?]
 */

module.exports = [
  ["da-vlookup-match","VLOOKUP 跨表匹配",["vlookup 匹配","跨表匹配数据","按编号取另一张表的字段","两表关联补字段"],["订单表和用户表怎么对应","根据商品编号从价格表取单价","两张表按编号匹配一下"],["先统一关联键的类型，文本型数字和数值匹配不上。","找不到多半是空格或格式问题。"],"先用 TRIM 清掉键两侧空格并统一类型，再用 VLOOKUP(键, 区域, 列号, FALSE) 精确匹配，区域加 $ 锁定。需要向左查找时改用 INDEX+MATCH。",[[["先统一关联键的类型，文本型数字和数值匹配不上。","找不到多半是空格或格式问题。"],"先用 TRIM 清掉键两侧空格并统一类型，再用 VLOOKUP(键, 区域, 列号, FALSE) 精确匹配，区域加 $ 锁定。需要向左查找时改用 INDEX+MATCH。"],[["对方表里关联键有重复。"],"有重复键时 VLOOKUP 只返回第一条，先查重；要合并多条就换 SUMIFS，或在表里加辅助列拼出唯一键再匹配。"]],1.1,[["Read","data/订单明细.xlsx","读取 2 个 sheet，共 12480 行"],["Write","scripts/match_orders.py","写入 34 行"]],[["scripts/match_orders.py","python",`from openpyxl import load_workbook

wb = load_workbook("data/订单明细.xlsx")
order_ws = wb["订单"]
price_ws = wb["价格表"]
price = {}
for row in price_ws.iter_rows(min_row=2, values_only=True):
    price[str(row[0]).strip()] = row[1]

result = []
for row in order_ws.iter_rows(min_row=2, values_only=True):
    key = str(row[1]).strip()
    result.append(list(row) + [price.get(key, "未找到")])

out = wb.create_sheet("匹配结果")
out.append(["订单号", "商品编号", "数量", "单价"])
for item in result:
    out.append(item)
wb.save("data/订单_匹配结果.xlsx")
print("matched rows:", len(result))
`]]],
  ["da-xlookup-reverse","XLOOKUP 反向查找",["xlookup","向左查找","反向匹配取值","index match 替代"],["要根据后面的列找前面的编号","vlookup 只能向右怎么办","想从右往左取值"],["XLOOKUP 不限制查找方向。","老版本没有它就用 INDEX+MATCH 组合。"],"XLOOKUP(查找值, 查找列, 返回列, \"未找到\") 可以往任意方向查，还能自定义找不到时的提示。Excel 2019 及以下用 INDEX(返回列, MATCH(查找值, 查找列, 0))。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/xlookup.md","写入 22 行"]],[["docs/xlookup.md","markdown",`# 反向查找写法

XLOOKUP(查找值, 查找数组, 返回数组, [找不到时的值])

1. 查找数组和返回数组长度必须一致。
2. 最后一个参数填 "未找到" 可避免报错。
3. 需要多列返回时，把返回数组写成区域即可。

旧版本等价写法：
INDEX(返回区域, MATCH(查找值, 查找区域, 0))

注意：MATCH 的第三参数为 0 才是精确匹配。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
`]]],
  ["da-sumifs-multi","SUMIFS 多条件汇总",["sumifs","多条件求和","按月份汇总金额","条件统计额度"],["算每个部门每月的费用","同时满足两个条件的销量","分渠道统计销售额"],["SUMIFS 的求和列放第一个参数。","条件列和条件要成对出现，顺序不能乱。"],"SUMIFS(求和列, 条件列1, 条件1, 条件列2, 条件2) 可以叠加任意多条件。日期条件用 \">=&$H$1\" 这种写法配合单元格，比手写死日期更好维护。",[[["SUMIFS 的求和列放第一个参数。","条件列和条件要成对出现，顺序不能乱。"],"SUMIFS(求和列, 条件列1, 条件1, 条件列2, 条件2) 可以叠加任意多条件。日期条件用 \">=&$H$1\" 这种写法配合单元格，比手写死日期更好维护。"],[["条件里需要模糊匹配。"],"在条件里用通配符，比如 \"华东*\" 匹配所有华东区域，星号代表任意字符；确切的星号要写成 ~*。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/月度费用汇总.xlsx","生成 12 行汇总"]],[["excel/月度费用汇总.xlsx","excel",`SUMIFS 结构示例（A 列部门，B 列月份，C 列金额）：

=SUMIFS(C:C, A:A, "市场部", B:B, "2025-01")

多月份一次算：
=SUMIFS(C:C, A:A, "市场部", B:B, ">="&DATE(2025,1,1), B:B, "<="&DATE(2025,3,31))

带通配符：
=SUMIFS(C:C, A:A, "*华东*")

注意事项：
1. 条件区域与求和区域行数一致。
2. 文本条件区分大小写不敏感。
3. 空单元格在条件中视为 0 或空文本。
说明：公式以 Excel 365 为例，低版本可能需数组公式。
`]]],
  ["da-excel-dedupe","删除重复记录",["删除重复项","重复数据清理","数据去重","保留唯一值"],["表里有很多重复行怎么删","按两个字段判重","留最早的一条记录"],["先定义清楚按哪些列判重。","删之前务必备份，重复里可能藏着有效信息。"],"选中数据后用「数据 - 删除重复项」，勾选参与判重的列。想保留最早一条，先按时间排序再去重；需要更复杂的规则就加辅助列拼接关键字段后判重。",[[["先定义清楚按哪些列判重。","删之前务必备份，重复里可能藏着有效信息。"],"选中数据后用「数据 - 删除重复项」，勾选参与判重的列。想保留最早一条，先按时间排序再去重；需要更复杂的规则就加辅助列拼接关键字段后判重。"],[["对方担心误删有效数据。"],"先在副本上操作，并用 COUNTIF 统计每个键出现次数，重复两次以上的再人工抽查几条，确认规则没问题再删原表。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/dedupe.py","写入 26 行"]],[["scripts/dedupe.py","python",`import pandas as pd

df = pd.read_excel("data/客户名单.xlsx")
print("去重前:", len(df))

key_cols = ["姓名", "手机号"]
dup = df[df.duplicated(subset=key_cols, keep=False)]
print("疑似重复:", len(dup))

# 保留最后出现的记录
clean = df.drop_duplicates(subset=key_cols, keep="last")
clean.to_excel("data/客户名单_去重.xlsx", index=False)

removed = len(df) - len(clean)
print("已删除重复行:", removed)
`]]],
  ["da-excel-split-column","按分隔符分列",["文本分列","按符号拆分","一列拆多列","分列功能在哪"],["姓名和工号在同一格怎么拆开","按逗号拆成三列","地址拆成省市区"],["先看分隔符是否统一。","中文逗号和英文逗号要分别处理。"],"选中被拆列，用「数据 - 分列」，选分隔符号并勾选实际符号，例如逗号或竖线。分隔符不统一时先用 SUBSTITUTE 统一，或直接用 Ctrl+E 快速填充识别规律。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/split_cols.py","写入 24 行"]],[["scripts/split_cols.py","python",`import pandas as pd

df = pd.read_excel("data/联系人.xlsx")
col = df["姓名工号"].astype(str)

# 统一分隔符后拆分
norm = col.str.replace("，", ",", regex=False)
parts = norm.str.split(",", n=1, expand=True)
parts.columns = ["姓名", "工号"]

df = pd.concat([df.drop(columns=["姓名工号"]), parts], axis=1)
df["工号"] = df["工号"].str.strip()
df.to_excel("data/联系人_拆分.xlsx", index=False)
print(df.head())
# 参数说明：输入路径可按实际环境调整
`]]],
  ["da-excel-phone-mask","手机号打码",["excel 手机号脱敏","号码打码","隐私掩码","中间四位隐藏"],["导出的表要隐藏中间四位","客户手机号怎么打码","批量脱敏电话号码"],["打码后无法还原，先留原始列备份。","用公式比逐个改安全。"],"用 REPLACE(手机号, 4, 4, \"****\") 把第 4 到 7 位换成星号；要先备份原列。批量处理建议直接加公式列，核对无误后再选择性粘贴为数值。",[[["打码后无法还原，先留原始列备份。","用公式比逐个改安全。"],"用 REPLACE(手机号, 4, 4, \"****\") 把第 4 到 7 位换成星号；要先备份原列。批量处理建议直接加公式列，核对无误后再选择性粘贴为数值。"],[["还要顺带隐藏邮箱。"],"邮箱用 LEFT(邮箱, FIND(\"@\", 邮箱)-1) 取出用户名，再把前三位保留、其余换成星号，最后拼回 @ 和域名即可。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/mask.py","写入 18 行"]],[["scripts/mask.py","python",`import pandas as pd

df = pd.read_excel("data/客户表.xlsx")
raw = df["手机号"].astype(str)

masked = raw.str[:3] + "****" + raw.str[7:]
df["手机号"] = masked

email = df["邮箱"].astype(str)
name_part = email.str.split("@").str[0]
domain = email.str.split("@").str[1]
df["邮箱"] = name_part.str[:3] + "***@" + domain

df.to_excel("data/客户表_脱敏.xlsx", index=False)
print(df[["手机号", "邮箱"]].head())
`]]],
  ["da-excel-idcard","身份证提取生日性别",["身份证号提取生日","号码合法性检查","出生日期提取","性别从身份证判断"],["从身份证号算年龄","提取身份证里的出生日期","判断男女性别"],["18 位身份证第 7 到 14 位是生日。","第 17 位奇数为男、偶数为女。"],"生日用 MID(身份证, 7, 8) 取出后套 DATE 转成日期；性别看 MID(身份证, 17, 1) 的奇偶，用 MOD 判断。再顺手用 LEN 和校验位验证号码合法性，避免脏数据。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/身份证解析.xlsx","生成 3 列派生字段"]],[["excel/身份证解析.xlsx","excel",`假设 A2 为 18 位身份证号：

出生日期：
=DATE(MID(A2,7,4), MID(A2,11,2), MID(A2,13,2))

年龄（到今日）：
=DATEDIF(DATE(MID(A2,7,4),MID(A2,11,2),MID(A2,13,2)), TODAY(), "Y")

性别：
=IF(MOD(MID(A2,17,1),2)=1,"男","女")

合法性检查：
=IF(LEN(A2)=18,"位数正确","位数异常")

注意：15 位老身份证需先补全为 18 位。
`]]],
  ["da-excel-date-fmt","日期格式统一",["日期格式转换","文本转日期","日期补零","统一成 yyyy-mm-dd"],["导进来的日期是文本","有的斜杠有的横杠","日期排序不对"],["Excel 里日期本质是序列号。","文本型日期需要先转真日期才能排序计算。"],"用「分列」最后一列选日期格式可批量转换；零散数据用 DATEVALUE 转数值，再用 TEXT 套成目标格式。格式不统一时先 SUBSTITUTE 把斜杠和点替换成横杠。",[[["Excel 里日期本质是序列号。","文本型日期需要先转真日期才能排序计算。"],"用「分列」最后一列选日期格式可批量转换；零散数据用 DATEVALUE 转数值，再用 TEXT 套成目标格式。格式不统一时先 SUBSTITUTE 把斜杠和点替换成横杠。"],[["有些是 20251201 这种八位数。"],"用 DATE(LEFT(x,4), MID(x,5,2), RIGHT(x,2)) 拆开再组合，然后设置单元格格式为 yyyy-mm-dd 即可。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/fix_dates.py","写入 22 行"]],[["scripts/fix_dates.py","python",`import pandas as pd

df = pd.read_excel("data/订单.xlsx")
s = df["下单日期"].astype(str).str.strip()

s = s.str.replace("/", "-", regex=False)
s = s.str.replace(".", "-", regex=False)

eight = s.str.match(r"^\\d{8}$")
s.loc[eight] = (
    s.loc[eight].str[:4] + "-" + s.loc[eight].str[4:6] + "-" + s.loc[eight].str[6:]
)

df["下单日期"] = pd.to_datetime(s, errors="coerce")
print("转换失败行数:", df["下单日期"].isna().sum())
df.to_excel("data/订单_日期修正.xlsx", index=False)
`]]],
  ["da-excel-workday","计算工作日天数",["工作日天数","扣除节假日","networkdays","调休计算"],["算项目之间隔了多少个工作日","排除法定假日","两个日期的工作日间隔"],["NETWORKDAYS 自动排除周末。","第三个参数传节假日列表，调休上班日要额外加回。"],"NETWORKDAYS(开始, 结束, 节假日区域) 返回排除周末和指定假日的工作日数；如果存在调休补班，用 NETWORKDAYS.INTL 自定义周末，或把补班日加回去。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/排期.xlsx","写入公式 8 行"]],[["excel/排期.xlsx","excel",`基础用法：
=NETWORKDAYS(A2, B2)

排除节假日：
=NETWORKDAYS(A2, B2, $H$2:$H$20)

自定义周末（周五周六休息）：
=NETWORKDAYS.INTL(A2, B2, 7, $H$2:$H$20)

只算某月工作日：
=NETWORKDAYS(DATE(2025,6,1), DATE(2025,6,30), 节假日表!$A$2:$A$10)

注意：起止日期都计入，且为闭区间。
说明：公式以 Excel 365 为例，低版本可能需数组公式。
把公式填入首行后向下拖拽填充。
`]]],
  ["da-excel-pivot","透视表拖拽汇总",["数据透视表","拖拽汇总","按部门汇总额","交叉汇总"],["想按部门和月份看费用","怎么快速做交叉汇总","不用公式统计各品类销量"],["透视表适合维度少、指标单一的汇总。","数据源要规范：无合并单元格、无小计行。"],"选中数据插入透视表，把部门拖到行、月份拖到列、金额拖到值区域，值字段设置改成求和。刷新前先确认数据源范围，新增行要扩展区域或用表格对象自动扩展。",[[["透视表适合维度少、指标单一的汇总。","数据源要规范：无合并单元格、无小计行。"],"选中数据插入透视表，把部门拖到行、月份拖到列、金额拖到值区域，值字段设置改成求和。刷新前先确认数据源范围，新增行要扩展区域或用表格对象自动扩展。"],[["对方要的是占比而不是绝对值。"],"在值字段设置里选「值显示方式」，用列汇总的百分比或父行汇总百分比，就能一步得到结构占比，不必另建辅助列。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/make_pivot.py","写入 20 行"]],[["scripts/make_pivot.py","python",`import pandas as pd

df = pd.read_excel("data/费用明细.xlsx")
pivot = pd.pivot_table(
    df,
    index="部门",
    columns="月份",
    values="金额",
    aggfunc="sum",
    fill_value=0,
    margins=True,
)
pivot["合计"] = pivot.sum(axis=1)
pivot.to_excel("data/部门月度汇总.xlsx")
print(pivot)
`]]],
  ["da-excel-pq-merge","Power Query 合并多簿",["power query 合并","多簿合并","追加查询","合并多个工作簿"],["有 12 个月的表要合到一起","多个分公司的表格格式一样","一次合并整个文件夹的表"],["结构一致才适合追加。","用文件夹导入比逐个添加省事得多。"],"在 Power Query 里用「获取数据 - 来自文件 - 从文件夹」，选中目录后点合并并转换，12 个同结构表会自动纵向追加；字段名不一致时在这里统一改名再上载。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/pq_merge.md","写入 18 行"]],[["docs/pq_merge.md","markdown",`# Power Query 合并文件夹

1. 数据 - 获取数据 - 来自文件 - 从文件夹。
2. 选择目录后点「合并并转换数据」。
3. 选中示例文件，确认列名与顺序。
4. 在查询编辑器里统一字段名与类型。
5. 删除多余列，关闭并上载。

增量更新：
新文件放入同一目录，右键查询选「刷新」即可。

适用前提：
各表列名、顺序、类型一致；若不一致，
在编辑器里手动调整后再追加。
> 备注：以上口径需与数据团队确认后固化。
`]]],
  ["da-excel-pq-unpivot","逆透视列转行",["逆透视","长表宽表互换","宽表转长表","unpivot"],["每个月一列太宽想变成行","把横向月份表变纵向","宽表怎么转长表"],["逆透视是转置的利器。","日期列名会变成属性值，需要再转类型。"],"选中除主键外的所有月份列，在 Power Query 里用「逆透视列」，宽表立刻变成长表，得到「属性-值」两列；再把属性列转成日期，就能正常做时间序列分析。",[[["逆透视是转置的利器。","日期列名会变成属性值，需要再转类型。"],"选中除主键外的所有月份列，在 Power Query 里用「逆透视列」，宽表立刻变成长表，得到「属性-值」两列；再把属性列转成日期，就能正常做时间序列分析。"],[["只想逆透视部分列。"],"用「逆透视其他列」：先选中要保持不变的维度列，再执行该命令，剩下的列全部转成长表，维度自动重复填充。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/unpivot.py","写入 20 行"]],[["scripts/unpivot.py","python",`import pandas as pd

df = pd.read_excel("data/月度销售_宽表.xlsx")
long = df.melt(
    id_vars=["门店"],
    var_name="月份",
    value_name="销售额",
)
long["月份"] = pd.to_datetime(long["月份"] + "-01")
long = long.sort_values(["门店", "月份"])
long.to_excel("data/月度销售_长表.xlsx", index=False)
print(long.head(8))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
`]]],
  ["da-excel-iferror","公式报错兜底",["iferror","公式报错","显示为空","屏蔽错误值"],["除以零显示 #DIV/0","vlookup 找不到很难看","让错误值显示横杠"],["先判断错误来源再决定兜底值。","无脑包 IFERROR 会掩盖真实问题。"],"用 IFERROR(原公式, \"\") 让错误显示为空，或填 0、横杠。但最好只在展示层兜底，计算层保留错误便于排查；VLOOKUP 找不到时也可以单独用 ISNA 判断给出提示文案。",[[["先判断错误来源再决定兜底值。","无脑包 IFERROR 会掩盖真实问题。"],"用 IFERROR(原公式, \"\") 让错误显示为空，或填 0、横杠。但最好只在展示层兜底，计算层保留错误便于排查；VLOOKUP 找不到时也可以单独用 ISNA 判断给出提示文案。"],[["对方担心把错数当 0。"],"不要用 IFERROR 统一吞掉，改为按错误类型处理：除零返回 0，查找不到返回「无数据」，类型错误返回「待核对」，这样下游不会把异常混进汇总。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/兜底示例.xlsx","写入 6 个公式"]],[["excel/兜底示例.xlsx","excel",`除法兜底：
=IFERROR(A2/B2, 0)

查找不到给文案：
=IF(ISNA(VLOOKUP(D2, 价格表!A:B, 2, FALSE)), "无报价", VLOOKUP(D2, 价格表!A:B, 2, FALSE))

统一显示横杠：
=IFERROR(C2, "-")

统计时排除错误：
=AGGREGATE(9, 6, C2:C100)

说明：AGGREGATE 第二参数 6 表示忽略错误值。
说明：公式以 Excel 365 为例，低版本可能需数组公式。
把公式填入首行后向下拖拽填充。
`]]],
  ["da-excel-rank","分组内排名",["组内排名","rank 函数","部门内排名","中国式排名"],["每个人在自己部门里排第几","同分不占名次怎么排","业绩排行榜"],["RANK 默认同分同名次且会跳号。","中国式排名可用 SUMPRODUCT 实现。"],"用 RANK.EQ(分值, 全部分值) 做全局排名；分组排名套一层减法：RANK.EQ(分值, IF(部门=当前部门， 分值)) 需要数组公式。同分不跳号用 SUMPRODUCT((分值>当前分值)*1)+1。",[[["RANK 默认同分同名次且会跳号。","中国式排名可用 SUMPRODUCT 实现。"],"用 RANK.EQ(分值, 全部分值) 做全局排名；分组排名套一层减法：RANK.EQ(分值, IF(部门=当前部门， 分值)) 需要数组公式。同分不跳号用 SUMPRODUCT((分值>当前分值)*1)+1。"],[["想要并列名次后面接着排。"],"用 RANK.EQ 本身就会跳号（两个第二之后是第四）；若要并列且不跳号，用 SUMPRODUCT((组内分值>=当前分值)*(组内人次))+... 实际常用 COUNTIF 变体，按「比当前分高的人数+1」计算即可。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/rank_demo.py","写入 16 行"]],[["scripts/rank_demo.py","python",`import pandas as pd

df = pd.read_excel("data/业绩.xlsx")
df["部门排名"] = df.groupby("部门")["业绩"].rank(
    method="min", ascending=False
)
df["全局排名"] = df["业绩"].rank(method="min", ascending=False)
df = df.sort_values(["部门", "部门排名"])
df.to_excel("data/业绩_排名.xlsx", index=False)
print(df.head(10))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-excel-yoy","同环比计算",["同比增长","环比增长率","同比公式","增长率计算"],["今年比去年涨了多少","本月比上月增长几个点","同比环比一起算"],["同比看年同期，环比看上一期。","基期为 0 时要特殊处理。"],"同比增长率 =(本期-去年同期)/去年同期，环比 =(本期-上期)/上期。用 IFERROR 或 IF(基期=0,\"-\",...) 处理基期为零的情况；报表里通常同时放绝对差值和百分比两列。",[[["同比看年同期，环比看上一期。","基期为 0 时要特殊处理。"],"同比增长率 =(本期-去年同期)/去年同期，环比 =(本期-上期)/上期。用 IFERROR 或 IF(基期=0,\"-\",...) 处理基期为零的情况；报表里通常同时放绝对差值和百分比两列。"],[["要固定年份切换。"],"把年份放进单元格，用 SUMIFS 按年份和月份取数，公式里引用该单元格，切换年份时无需改动公式。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/同环比看板.xlsx","写入 10 行公式"]],[["excel/同环比看板.xlsx","excel",`假设 A 列月份、B 列销售额：

同比增长率：
=(B2-B14)/B14

环比增长率：
=(B2-B1)/B1

安全版（基期为 0 时不显示）：
=IF(B14=0,"-",(B2-B14)/B14)

百分点差：
=B2-B14

按年份动态取数：
=SUMIFS($B:$B, $C:$C, $H$1, $D:$D, $H$2)
其中 H1 为年份、H2 为月份。
`]]],
  ["da-excel-count-distinct","不重复计数",["不重复计数","去重后计数","excel 不重复统计","唯一值个数"],["统计有多少个不同客户","一单多人怎么算人数","数清楚有几种商品"],["COUNTIF 不能直接去重计数。","可以用 SUMPRODUCT 或透视表的非重复计数。"],"经典写法 SUMPRODUCT((区域<>\"\")/COUNTIF(区域，区域&\"\")) 统计非空不重复个数；Excel 365 直接用 COUNTA(UNIQUE(区域))。透视表的话在值字段设置里选「非重复计数」。",[[["COUNTIF 不能直接去重计数。","可以用 SUMPRODUCT 或透视表的非重复计数。"],"经典写法 SUMPRODUCT((区域<>\"\")/COUNTIF(区域，区域&\"\")) 统计非空不重复个数；Excel 365 直接用 COUNTA(UNIQUE(区域))。透视表的话在值字段设置里选「非重复计数」。"],[["数据量很大怕卡。"],"SUMPRODUCT 全列引用会明显变慢，改成限定实际区域如 A2:A5000；或者用 Power Pivot 建度量值 DISTINCTCOUNT，量大时更稳。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/distinct_count.py","写入 16 行"]],[["scripts/distinct_count.py","python",`import pandas as pd

df = pd.read_excel("data/订单.xlsx")
customers = df["客户编号"].nunique()
products = df["商品编号"].nunique()
orders = df["订单号"].nunique()

print("客户数:", customers)
print("商品数:", products)
print("订单数:", orders)

summary = {
    "客户数": [customers],
    "商品数": [products],
    "订单数": [orders],
}
pd.DataFrame(summary).to_excel("data/去重计数.xlsx", index=False)
`]]],
  ["da-excel-topn","分组取前 N 名",["每组前几名","top n","组内最大","取前三名"],["每个品类卖得最好的三个商品","各部门绩效前二","每组取最大的一条"],["先排序再取行最直观。","公式法可用 LARGE+INDEX+MATCH。"],"最简单的办法是按组排序后加序号列，再筛序号<=N。纯公式用 LARGE 取第 N 大值，再用 INDEX+MATCH 反查对应名称；同值并列时需要辅助列构造唯一键。",[[["先排序再取行最直观。","公式法可用 LARGE+INDEX+MATCH。"],"最简单的办法是按组排序后加序号列，再筛序号<=N。纯公式用 LARGE 取第 N 大值，再用 INDEX+MATCH 反查对应名称；同值并列时需要辅助列构造唯一键。"],[["要取每组前 N 且带出整行。"],"用辅助列把「组名+排名」拼起来，再用 INDEX+MATCH 依次取前 N 个键，能稳定带出整行信息，避免只拿到数值。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/topn.py","写入 24 行"]],[["scripts/topn.py","python",`import pandas as pd

df = pd.read_excel("data/商品销售.xlsx")
df["组内排名"] = df.groupby("品类")["销量"].rank(
    method="first", ascending=False
)
top3 = df[df["组内排名"] <= 3].copy()
top3 = top3.sort_values(["品类", "组内排名"])
top3.to_excel("data/品类Top3.xlsx", index=False)
print(top3)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-excel-replace","批量替换文本",["批量替换","substitute","替换括号内容","统一称呼"],["把所有括注去掉","旧部门名换成新的","统一把经理改成主管"],["先确认替换规则会不会误伤。","SUBSTITUTE 区分大小写，注意英文。"],"用 SUBSTITUTE(文本， 旧串， 新串) 替换指定内容，嵌套多层可处理多种情况；批量清理不可见字符先用 CLEAN，再 TRIM。查找替换功能（Ctrl+H）适合一次性简单替换。",[[["先确认替换规则会不会误伤。","SUBSTITUTE 区分大小写，注意英文。"],"用 SUBSTITUTE(文本， 旧串， 新串) 替换指定内容，嵌套多层可处理多种情况；批量清理不可见字符先用 CLEAN，再 TRIM。查找替换功能（Ctrl+H）适合一次性简单替换。"],[["要按映射表批量替换。"],"把映射表放在单独 sheet，用 XLOOKUP 或 VLOOKUP 按旧值取新值，找不到时保留原文：IFERROR(VLOOKUP(...),原文），比手工替换可靠且可追溯。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/batch_replace.py","写入 18 行"]],[["scripts/batch_replace.py","python",`import pandas as pd

df = pd.read_excel("data/员工表.xlsx")
mapping = {"一部": "销售一部", "二部": "销售二部"}
df["部门"] = df["部门"].astype(str).str.strip()
df["部门"] = df["部门"].replace(mapping)
df["部门"] = df["部门"].str.replace(r"[()（）]", "", regex=True)
df["姓名"] = df["姓名"].astype(str).str.strip()
df.to_excel("data/员工表_规范.xlsx", index=False)
print(df["部门"].value_counts())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-excel-dropdown","做下拉选项",["下拉选项设置","下拉列表","限制输入选项","二级联动下拉"],["单元格里只能选指定几项","想做省市级联下拉","防止别人乱填状态"],["数据有效性是约束输入的入口。","联动下拉要用 INDIRECT 加命名区域。"],"选中单元格后在「数据 - 数据有效性」里选序列，来源填选项或区域。二级联动用 INDIRECT 把上级值拼成区域名，再作为下级序列来源，配合命名区域即可实现省市联动。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/dropdown_demo.py","写入 14 行"]],[["scripts/dropdown_demo.py","python",`from openpyxl import Workbook
from openpyxl.worksheet.datavalidation import DataValidation

wb = Workbook()
ws = wb.active
ws.title = "录入"
dv = DataValidation(type="list", formula1='"待处理,处理中,已完成"', allow_blank=True)
ws.add_data_validation(dv)
dv.add("B2:B100")

opt = wb.create_sheet("选项")
opt["A1"] = "待处理"
opt["A2"] = "处理中"
opt["A3"] = "已完成"
wb.save("data/下拉列表示例.xlsx")
print("ok")
`]]],
  ["da-excel-abc","ABC 分类",["abc 分类","重点物料划分","帕累托分类","累计占比分层"],["哪些商品贡献了大部分销量","给物料做 ABC 分级","找出关键的 20%"],["按金额降序排，算累计占比。","A 类通常占累计 80% 左右。"],"按销售额降序排列，新增累计占比列，再按阈值分层：累计占比 <=80% 为 A，80%~95% 为 B，其余为 C。用 COUNTIF 边界写法 IF(累计<=0.8,\"A\",IF(累计<=0.95,\"B\",\"C\")) 一键完成。",[[["按金额降序排，算累计占比。","A 类通常占累计 80% 左右。"],"按销售额降序排列，新增累计占比列，再按阈值分层：累计占比 <=80% 为 A，80%~95% 为 B，其余为 C。用 COUNTIF 边界写法 IF(累计<=0.8,\"A\",IF(累计<=0.95,\"B\",\"C\")) 一键完成。"],[["对方问阈值怎么定。"],"没有标准答案，先用 80/95 跑一遍看分布是否过于集中；若 A 类占比过小就把阈值放宽到 70/90，并在文档里写清本次口径，避免下次对不上。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/abc.py","写入 26 行"]],[["scripts/abc.py","python",`import pandas as pd

df = pd.read_excel("data/库存商品.xlsx")
df = df.sort_values("销售额", ascending=False)
total = df["销售额"].sum()
df["累计占比"] = df["销售额"].cumsum() / total
df["分类"] = df["累计占比"].apply(
    lambda x: "A" if x <= 0.8 else ("B" if x <= 0.95 else "C")
)
df.to_excel("data/商品ABC.xlsx", index=False)
print(df.groupby("分类")["销售额"].agg(["count", "sum"]))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-excel-freeze-print","冻结窗格与打印",["冻结首行","打印区域","每页重复表头","缩放打印"],["表头滚下去就看不到","打印时每页都要标题","一张表太宽打不全"],["冻结和打印是两回事，分开设。","打印区域建议配合缩放比例。"],"视图选项卡冻结首行或冻结窗格；打印时在页面布局里设打印区域、顶端标题行，并勾选将工作表缩放到一页宽。长表建议同时打开网格线选项按需关闭。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/excel_print.md","写入 14 行"]],[["docs/excel_print.md","markdown",`# 冻结与打印清单

冻结：
视图 - 冻结窗格 - 冻结首行 / 冻结首列。

打印：
1. 页面布局 - 打印区域 - 设置打印区域。
2. 页面布局 - 顶端标题行，选表头行。
3. 调整为合适大小：宽度设为 1 页。
4. 纸张方向按内容选横向或纵向。

其他：
- 隐藏网格线让报表更干净。
- 页眉页脚插入文件名与页码。
- 打印前用分页预览确认分页位置。
`]]],
  ["da-excel-macro","录制宏自动重复",["录制宏","批量操作宏","vba 入门","自动重复动作"],["同样的格式操作每天要做","想把重复步骤录下来","一键生成固定报表"],["录制前先想清楚步骤，减少回头改代码。","相对引用能让宏适配不同起始位置。"],"在开发工具里点录制宏，用相对引用模式操作一遍，停止后指定快捷键。宏会生成 VBA 代码，简单的循环和判断可以直接改；务必保存为启用宏的工作簿格式。",[[["录制前先想清楚步骤，减少回头改代码。","相对引用能让宏适配不同起始位置。"],"在开发工具里点录制宏，用相对引用模式操作一遍，停止后指定快捷键。宏会生成 VBA 代码，简单的循环和判断可以直接改；务必保存为启用宏的工作簿格式。"],[["担心宏不安全。"],"只运行自己录制或可信来源的宏，打开含宏文件时不要一律启用；把常用宏录到个人宏工作簿，并对关键步骤加提示框确认，避免误操作覆盖数据。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/format_report.bas","写入 20 行"]],[["scripts/format_report.bas","vb",`Sub 格式化日报()
    Application.ScreenUpdating = False
    Dim ws As Worksheet
    Set ws = ActiveSheet
    ws.Range("A1:F1").Font.Bold = True
    ws.Range("A1:F1").Interior.Color = RGB(221, 235, 247)
    ws.Columns("A:F").AutoFit
    ws.Range("A1").CurrentRegion.Borders.LineStyle = xlContinuous
    ws.Range("A:F").HorizontalAlignment = xlCenter
    ws.Range("G2").Formula = "=SUM(B2:E2)"
    ws.Range("G1").Value = "合计"
    Application.ScreenUpdating = True
End Sub
// 具体参数以实际环境为准
`]]],
  ["da-excel-flashfill","Ctrl+E 快速填充",["ctrl+e","快速填充","智能拆分","自动识别规律"],["有一列混合文本想拆开","从备注里提取数字","批量整理不规则数据"],["快速填充靠样例推断规律。","给两三个例子准确率会高很多。"],"在第一行手动写出期望结果，选中下一格按 Ctrl+E，Excel 会按规律批量填充。拆分、合并、提取都适用；规律不稳定时多在相邻单元格补充示例，让它重新学习。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/flashfill.md","写入 12 行"]],[["docs/flashfill.md","markdown",`# 快速填充用法

场景一：拆分姓名与工号
在旁列手动写一个正确结果，按 Ctrl+E。

场景二：从文本提取数字
样例：把「3 箱 25 件」变成「25」。
先手写一个，再 Ctrl+E。

场景三：统一格式
「20250101」写成「2025-01-01」后按 Ctrl+E。

技巧：
- 相邻列给 2 到 3 个样例更稳。
- 规律不清晰时改用公式。
- 结果错了用 Ctrl+Z 撤回。
`]]],
  ["da-excel-protect","锁定公式单元格",["保护公式","锁定单元格","防止别人改公式","工作表保护"],["发给同事只能填不能改公式","锁定表头区域","避免公式被误删"],["锁定要对单元格设置后再保护工作表。","保护工作表密码丢失无法找回。"],"全选单元格取消锁定，再单独选中公式区域勾选锁定，然后在审阅里保护工作表并设密码。这样别人只能在白单元格填写，公式不会被改；密码记牢，丢了无法恢复。",[[["锁定要对单元格设置后再保护工作表。","保护工作表密码丢失无法找回。"],"全选单元格取消锁定，再单独选中公式区域勾选锁定，然后在审阅里保护工作表并设密码。这样别人只能在白单元格填写，公式不会被改；密码记牢，丢了无法恢复。"],[["需要允许别人编辑部分区域。"],"在保护工作表前，选中允许编辑的区域，在「允许用户编辑区域」里添加并设置权限；再保护工作表，这些区域保持可填，其余仍受保护。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/protect.py","写入 18 行"]],[["scripts/protect.py","python",`from openpyxl import load_workbook
from openpyxl.styles import Protection

wb = load_workbook("data/预算表.xlsx")
ws = wb.active
ws.protection.sheet = True
ws.protection.password = "budget2025"

locked = Protection(locked=True)
editable = Protection(locked=False)
for row in ws["B2:B50"]:
    for cell in row:
        cell.protection = editable

for row in ws["C2:D50"]:
    for cell in row:
        cell.protection = locked

wb.save("data/预算表_保护.xlsx")
print("protected")
`]]],
  ["da-sql-groupby-having","GROUP BY 与 HAVING",["group by","分组聚合筛选","having 过滤","按类别汇总"],["算每个部门的平均工资","只看销量大于 100 的品类","分组之后还想再筛一遍"],["WHERE 在分组前过滤，HAVING 在分组后。","条件里出现聚合函数就必须写 HAVING。"],"WHERE 先过滤明细再分组，HAVING 对分组结果做过滤；COUNT(*)>10 这类聚合条件只能写在 HAVING。SELECT 里的非聚合字段都要出现在 GROUP BY 中，否则结果不确定。",[[["WHERE 在分组前过滤，HAVING 在分组后。","条件里出现聚合函数就必须写 HAVING。"],"WHERE 先过滤明细再分组，HAVING 对分组结果做过滤；COUNT(*)>10 这类聚合条件只能写在 HAVING。SELECT 里的非聚合字段都要出现在 GROUP BY 中，否则结果不确定。"],[["对方用的是 MySQL 宽松模式。"],"宽松模式允许 SELECT 出现未聚合的列，但取哪一行是不确定的，容易埋坑；建议显式写全 GROUP BY，跨库迁移时行为才一致。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/dept_avg.sql","写入 16 行"]],[["sql/dept_avg.sql","sql",`-- 部门平均工资
SELECT dept,
       AVG(salary) AS avg_salary,
       COUNT(*) AS headcount
FROM employee
WHERE status = "在职"
GROUP BY dept
HAVING COUNT(*) >= 5
ORDER BY avg_salary DESC;

-- 提示：WHERE 里不能用 AVG，聚合过滤放 HAVING。
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
`]]],
  ["da-sql-row-number","ROW_NUMBER 去重",["row_number","按组编号排序","取每组最新一条","重复记录只留一条"],["同一个订单有多条状态记录","只保留每个人最后一次登录","重复数据取最新的"],["按业务键分组，按时间倒序编号。","取编号为 1 的就是每组最新。"],"用 ROW_NUMBER() OVER (PARTITION BY 用户 ORDER BY 时间 DESC) 给每组记录编号，外层 WHERE rn=1 即得每组最新一条；比 DISTINCT 灵活，也能处理取第 N 条的需求。",[[["按业务键分组，按时间倒序编号。","取编号为 1 的就是每组最新。"],"用 ROW_NUMBER() OVER (PARTITION BY 用户 ORDER BY 时间 DESC) 给每组记录编号，外层 WHERE rn=1 即得每组最新一条；比 DISTINCT 灵活，也能处理取第 N 条的需求。"],[["想要去重且保留所有字段。"],"把窗口查询包一层子查询，按编号过滤；比 GROUP BY 好在能直接带出整行原始字段，不用把所有列都塞进聚合或分组键。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/dedupe_latest.sql","写入 18 行"]],[["sql/dedupe_latest.sql","sql",`WITH ranked AS (
  SELECT *,
         ROW_NUMBER() OVER (
           PARTITION BY user_id
           ORDER BY login_time DESC
         ) AS rn
  FROM login_log
)
SELECT user_id, login_time, device
FROM ranked
WHERE rn = 1;

-- 同一用户多次登录只保留最近一次。
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
`]]],
  ["da-sql-rank-funcs","RANK 与 DENSE_RANK",["不跳号排名","排名函数","同分怎么排","rank 区别"],["分数一样名次怎么算","想并列但不跳号","业绩排行榜sql"],["RANK 会跳号，DENSE_RANK 不跳。","ROW_NUMBER 强制唯一但同值会拆开。"],"RANK 同分同名次、后续跳号；DENSE_RANK 同分同名次、后续不跳号；ROW_NUMBER 无论是否同分都顺序编号。报表展示一般用 DENSE_RANK，取唯一记录用 ROW_NUMBER。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/rank_demo.sql","写入 14 行"]],[["sql/rank_demo.sql","sql",`SELECT user_name,
       score,
       RANK() OVER (ORDER BY score DESC) AS r,
       DENSE_RANK() OVER (ORDER BY score DESC) AS dr,
       ROW_NUMBER() OVER (ORDER BY score DESC) AS rn
FROM exam
ORDER BY score DESC;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
-- 若数据量过大，改为按天循环执行
-- 输出前先用 COUNT(*) 校验量级
`]]],
  ["da-sql-retention","留存率计算",["次日留存","留存率 sql","新客留存","7 日留存"],["新用户第二天还在的比例","算一下 7 日留存","留存率怎么统计"],["先找到每个用户的首次日期。","再看后续日期是否有行为。"],"先用 MIN(日期) 得到用户首登日，再用 LEFT JOIN 关联后续行为日期，按 DATEDIFF=1 或 <=7 判断是否回访，最后按首登日分组求回访比例。注意分母是同期新增用户数，口径要和运营对齐。",[[["先找到每个用户的首次日期。","再看后续日期是否有行为。"],"先用 MIN(日期) 得到用户首登日，再用 LEFT JOIN 关联后续行为日期，按 DATEDIFF=1 或 <=7 判断是否回访，最后按首登日分组求回访比例。注意分母是同期新增用户数，口径要和运营对齐。"],[["对方要的是留存矩阵。"],"把回访间隔从固定 1 天改成 0 到 N 天，按首登日分组交叉汇总，就得到同期群留存矩阵；分母统一用首登人数，别用累计活跃数。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/retention_7d.sql","写入 24 行"]],[["sql/retention_7d.sql","sql",`WITH first_day AS (
  SELECT user_id, MIN(login_date) AS fd
  FROM login_log
  GROUP BY user_id
),
retain AS (
  SELECT f.user_id, f.fd,
         DATEDIFF(l.login_date, f.fd) AS gap
  FROM first_day f
  JOIN login_log l ON l.user_id = f.user_id
)
SELECT fd,
       COUNT(DISTINCT CASE WHEN gap = 1 THEN user_id END) * 1.0
         / COUNT(DISTINCT user_id) AS d1_rate,
       COUNT(DISTINCT CASE WHEN gap BETWEEN 1 AND 7 THEN user_id END) * 1.0
         / COUNT(DISTINCT user_id) AS d7_rate
FROM retain
GROUP BY fd
ORDER BY fd;
`]]],
  ["da-sql-funnel","漏斗转化统计",["漏斗分析","转化率 sql","步骤流失","注册到下单转化"],["从浏览到下单每步剩多少","哪一步流失最多","算一下整体转化率"],["把各步骤人数分别去重统计。","用条件聚合一次算出各层。"],"对每个步骤做 COUNT(DISTINCT user_id)，再用一条 SQL 的条件聚合同时输出各层人数和相对上一层的转化率；最上层作分母可看整体转化。步骤定义要与埋点文档一致，否则数字会打架。",[[["把各步骤人数分别去重统计。","用条件聚合一次算出各层。"],"对每个步骤做 COUNT(DISTINCT user_id)，再用一条 SQL 的条件聚合同时输出各层人数和相对上一层的转化率；最上层作分母可看整体转化。步骤定义要与埋点文档一致，否则数字会打架。"],[["步骤之间时间窗口有限制。"],"在关联时加上时间约束，比如下单需发生在浏览后 24 小时内，用 LAG 取上一步时间再比较，避免把无关行为算进同一条漏斗。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/funnel.sql","写入 22 行"]],[["sql/funnel.sql","sql",`SELECT
  COUNT(DISTINCT CASE WHEN step = "曝光" THEN uid END) AS s1,
  COUNT(DISTINCT CASE WHEN step = "点击" THEN uid END) AS s2,
  COUNT(DISTINCT CASE WHEN step = "加购" THEN uid END) AS s3,
  COUNT(DISTINCT CASE WHEN step = "支付" THEN uid END) AS s4,
  ROUND(COUNT(DISTINCT CASE WHEN step = "支付" THEN uid END) * 100.0
        / NULLIF(COUNT(DISTINCT CASE WHEN step = "曝光" THEN uid END), 0), 2) AS cvr
FROM funnel_log
WHERE dt = "2025-06-01";
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
`]]],
  ["da-sql-yoy","SQL 同环比",["sql 同比","sql 环比","同期对比","lag 环比"],["今年每月对比去年","本月比上月增长多少","用 sql 算同比"],["同比用自连接或 LAG 跨年。","环比用 LAG 取上一期最方便。"],"环比用 LAG(指标, 1) OVER (ORDER BY 月份) 取上期值再相除；同比要么按年份错位自连接，要么用 LAG(指标, 12) 处理连续月份。基期为 0 时用 NULLIF 防止除零报错。",[[["同比用自连接或 LAG 跨年。","环比用 LAG 取上一期最方便。"],"环比用 LAG(指标, 1) OVER (ORDER BY 月份) 取上期值再相除；同比要么按年份错位自连接，要么用 LAG(指标, 12) 处理连续月份。基期为 0 时用 NULLIF 防止除零报错。"],[["跨年且月份不连续。"],"别用固定偏移，改用日期维度表补齐月份并关联上年同期，缺失月份自然为 NULL，报表上显示为空而不是 0，避免误导。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/yoy_mom.sql","写入 18 行"]],[["sql/yoy_mom.sql","sql",`SELECT month,
       amount,
       LAG(amount, 1) OVER (ORDER BY month) AS prev_month,
       LAG(amount, 12) OVER (ORDER BY month) AS prev_year,
       ROUND((amount - LAG(amount, 1) OVER (ORDER BY month)) * 100.0
             / NULLIF(LAG(amount, 1) OVER (ORDER BY month), 0), 2) AS mom_pct,
       ROUND((amount - LAG(amount, 12) OVER (ORDER BY month)) * 100.0
             / NULLIF(LAG(amount, 12) OVER (ORDER BY month), 0), 2) AS yoy_pct
FROM monthly_sales;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
`]]],
  ["da-sql-percentile","分位数与中位数",["分位数","percentile","中位数 sql","收入分布"],["算一下用户消费的中位数","收入前 10% 的门槛","分位数怎么算"],["AVG 会被极值拉偏，中位数更稳。","不同数据库分位函数名不一样。"],"MySQL 8 用 PERCENTILE_CONT 或窗口 NTILE 近似；Hive 有 percentile_approx；PostgreSQL 用 percentile_cont。没有原生函数时，先排序再用 ROW_NUMBER 定位中间行是最通用的写法。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/median.sql","写入 16 行"]],[["sql/median.sql","sql",`-- PostgreSQL 精确分位
SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY amount) AS median,
       percentile_cont(0.9) WITHIN GROUP (ORDER BY amount) AS p90
FROM orders;

-- 通用写法：排序定位中间行
WITH t AS (
  SELECT amount,
         ROW_NUMBER() OVER (ORDER BY amount) AS rn,
         COUNT(*) OVER () AS c
  FROM orders
)
SELECT AVG(amount) FROM t
WHERE rn IN (FLOOR((c+1)/2.0), CEIL((c+1)/2.0));
-- 结果字段需与指标口径文档核对
`]]],
  ["da-sql-topn-group","每组 TopN",["分组 top n","每个部门最高薪","组内前几条","partition by top"],["每个品类销量前三","各部门工资最高的两人","每组取最大的一条"],["先编号再按编号过滤。","PARTITION BY 决定分组边界。"],"用 ROW_NUMBER() OVER (PARTITION BY 组 ORDER BY 指标 DESC) 生成组内序号，外层 WHERE rn<=N 取前 N；并列情况想全部保留就换 RANK 并按序号过滤。",[[["先编号再按编号过滤。","PARTITION BY 决定分组边界。"],"用 ROW_NUMBER() OVER (PARTITION BY 组 ORDER BY 指标 DESC) 生成组内序号，外层 WHERE rn<=N 取前 N；并列情况想全部保留就换 RANK 并按序号过滤。"],[["并列也要全带出来。"],"改用 RANK() 或 DENSE_RANK() 作为序号，再筛 <=N，这样同值的记录会一起出现；但组内条数可能超过 N，需要业务确认口径。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/topn_group.sql","写入 16 行"]],[["sql/topn_group.sql","sql",`WITH t AS (
  SELECT dept, emp_name, salary,
         ROW_NUMBER() OVER (PARTITION BY dept ORDER BY salary DESC) AS rn
  FROM employee
)
SELECT dept, emp_name, salary
FROM t
WHERE rn <= 2
ORDER BY dept, rn;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
`]]],
  ["da-sql-pivot-case","CASE WHEN 行转列",["行转列","case when 汇总","行列转换","月份横向展示"],["把月份变成列","每个商品各月一列","行数据横着展示"],["行转列的核心是条件聚合。","月份较多时考虑动态 SQL。"],"用 SUM(CASE WHEN 月份=\"2025-01\" THEN 金额 ELSE 0 END) 把每个月份做成一列；列数固定时手写即可，月份动态增加时用存储过程或应用层拼 SQL 更合适。",[[["行转列的核心是条件聚合。","月份较多时考虑动态 SQL。"],"用 SUM(CASE WHEN 月份=\"2025-01\" THEN 金额 ELSE 0 END) 把每个月份做成一列；列数固定时手写即可，月份动态增加时用存储过程或应用层拼 SQL 更合适。"],[["列数很多不想手写。"],"把月份列表查出来后在应用层拼 CASE WHEN 片段生成 SQL；纯数据库内可用 PIVOT（SQL Server/Oracle）或 crosstab 扩展（PostgreSQL）。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/pivot_case.sql","写入 16 行"]],[["sql/pivot_case.sql","sql",`SELECT product,
       SUM(CASE WHEN month = "2025-01" THEN amount ELSE 0 END) AS m01,
       SUM(CASE WHEN month = "2025-02" THEN amount ELSE 0 END) AS m02,
       SUM(CASE WHEN month = "2025-03" THEN amount ELSE 0 END) AS m03,
       SUM(amount) AS total
FROM sales
GROUP BY product
ORDER BY total DESC;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
-- 若数据量过大，改为按天循环执行
`]]],
  ["da-sql-unpivot-union","UNION ALL 列转行",["列转行","union all 拆列","宽表变长表","多列合并成一列"],["每个月一列想变纵向","把多个指标列拆成行","宽表拆长表"],["列转行就是逐列构造再堆叠。","每段 SELECT 的列名和类型要一致。"],"为每个待拆列写一段 SELECT 常量标签加原列值，再用 UNION ALL 纵向堆叠；指标列多时配合应用层循环生成，注意各段列的顺序和类型完全一致。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/unpivot_union.sql","写入 18 行"]],[["sql/unpivot_union.sql","sql",`SELECT product, "2025-01" AS month, m01 AS amount FROM sales
UNION ALL
SELECT product, "2025-02", m02 FROM sales
UNION ALL
SELECT product, "2025-03", m03 FROM sales
ORDER BY product, month;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
-- 若数据量过大，改为按天循环执行
-- 输出前先用 COUNT(*) 校验量级
-- 该查询只读，不会修改业务表
`]]],
  ["da-sql-missing-users","LEFT JOIN 找缺失",["left join 找缺失","没购买过的用户","反连接","两批数据差异"],["注册了但从没下单的人","两张名单对比找差集","哪些用户缺记录"],["LEFT JOIN 后筛右表主键为空。","NOT IN 遇到 NULL 会踩坑。"],"把用户表 LEFT JOIN 订单表，取订单主键 IS NULL 的记录，就是从未下单用户；比 NOT IN 安全，因为 NOT IN 的子查询一旦含 NULL 结果会整体为空。",[[["LEFT JOIN 后筛右表主键为空。","NOT IN 遇到 NULL 会踩坑。"],"把用户表 LEFT JOIN 订单表，取订单主键 IS NULL 的记录，就是从未下单用户；比 NOT IN 安全，因为 NOT IN 的子查询一旦含 NULL 结果会整体为空。"],[["两张表都很大。"],"优先在订单表上按用户去重再 LEFT JOIN，减少比对行数；如果数据库支持，用 NOT EXISTS 通常比 LEFT JOIN 更易被优化器识别。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/missing_users.sql","写入 16 行"]],[["sql/missing_users.sql","sql",`SELECT u.user_id, u.register_date
FROM users u
LEFT JOIN (
  SELECT DISTINCT user_id FROM orders
) o ON u.user_id = o.user_id
WHERE o.user_id IS NULL
ORDER BY u.register_date;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
-- 若数据量过大，改为按天循环执行
-- 输出前先用 COUNT(*) 校验量级
`]]],
  ["da-sql-not-exists","NOT EXISTS 排除已购",["not exists","排除已下单","反连接写法","从未购买"],["老用户里剔除买过的","找没领券的用户","排除已经付费的账号"],["NOT EXISTS 是相关子查询。","写反了会变成「存在即返回」。"],"WHERE NOT EXISTS (SELECT 1 FROM 订单 WHERE 订单.uid = 用户.uid) 表示没有任何匹配订单；注意关联条件写在子查询里，方向别搞反，否则结果完全相反。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/not_exists_demo.sql","写入 14 行"]],[["sql/not_exists_demo.sql","sql",`SELECT u.user_id, u.nickname
FROM users u
WHERE NOT EXISTS (
  SELECT 1 FROM orders o
  WHERE o.user_id = u.user_id
    AND o.created_at >= "2025-01-01"
);
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
-- 若数据量过大，改为按天循环执行
-- 输出前先用 COUNT(*) 校验量级
`]]],
  ["da-sql-calendar-gap","补齐缺失日期",["补齐空档日期","日历表","连续日期序列","缺失日期填充"],["有的日期没有数据要补零","按天出报表不能断档","生成连续日期"],["事实表只记有行为的日期。","关联日历表就能补齐。"],"建一张日期维度表或用递归 CTE 生成连续日期序列，再 LEFT JOIN 事实表，缺失的日期以 0 或 NULL 补齐；报表趋势就不会因为空档出现假拐点。",[[["事实表只记有行为的日期。","关联日历表就能补齐。"],"建一张日期维度表或用递归 CTE 生成连续日期序列，再 LEFT JOIN 事实表，缺失的日期以 0 或 NULL 补齐；报表趋势就不会因为空档出现假拐点。"],[["数据库不支持递归 CTE。"],"用数字辅助表：SELECT DATE_ADD(起始日， INTERVAL n DAY) FROM numbers，其中 n 从 0 到所需天数，简单且通用。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/calendar_fill.sql","写入 20 行"]],[["sql/calendar_fill.sql","sql",`WITH RECURSIVE cal AS (
  SELECT DATE("2025-01-01") AS d
  UNION ALL
  SELECT DATE_ADD(d, INTERVAL 1 DAY) FROM cal
  WHERE d < "2025-01-31"
)
SELECT c.d,
       COALESCE(SUM(o.amount), 0) AS amount
FROM cal c
LEFT JOIN orders o ON o.pay_date = c.d
GROUP BY c.d
ORDER BY c.d;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
`]]],
  ["da-sql-rfm","RFM 分层",["rfm 分层","客户价值分层","最近消费分层","rfm sql"],["按最近消费给用户分级","高价值客户怎么筛","rfm 模型落地"],["R 越小越好，F 和 M 越大越好。","分箱可以用 NTILE 均分。"],"先按用户聚合出最近消费间隔 R、消费次数 F、消费金额 M，再用 NTILE(5) 分别打分，最后按分值组合划分高价值、沉睡、流失等层级；阈值也可按业务经验切。",[[["R 越小越好，F 和 M 越大越好。","分箱可以用 NTILE 均分。"],"先按用户聚合出最近消费间隔 R、消费次数 F、消费金额 M，再用 NTILE(5) 分别打分，最后按分值组合划分高价值、沉睡、流失等层级；阈值也可按业务经验切。"],[["均分导致每档人数一样。"],"均分适合对比，但不符合业务直觉时可改成分位数切档，或直接用固定阈值，并在报表注明分档规则。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/rfm.sql","写入 24 行"]],[["sql/rfm.sql","sql",`WITH agg AS (
  SELECT user_id,
         DATEDIFF(CURRENT_DATE, MAX(pay_date)) AS recency,
         COUNT(*) AS freq,
         SUM(amount) AS monetary
  FROM orders GROUP BY user_id
),
score AS (
  SELECT user_id,
         NTILE(5) OVER (ORDER BY recency ASC) AS r,
         NTILE(5) OVER (ORDER BY freq DESC) AS f,
         NTILE(5) OVER (ORDER BY monetary DESC) AS m
  FROM agg
)
SELECT user_id, r, f, m,
       CASE WHEN r>=4 AND f>=4 AND m>=4 THEN "高价值"
            WHEN r<=2 THEN "流失风险"
            ELSE "一般" END AS level
FROM score;
`]]],
  ["da-sql-cohort","同期群留存矩阵",["cohort 分析","同期群留存","分月留存矩阵","留存曲线 sql"],["按注册月份看后续留存","画留存热力图要什么数据","每批用户的留存走势"],["先算首登月和回访间隔。","按首登月分组交叉汇总。"],"以用户首登月为 cohort，统计每个首登月在不同间隔天的回访人数，除以该 cohort 总人数得到留存率矩阵；行是首登月、列是间隔天，可直接喂给热力图。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/cohort_matrix.sql","写入 24 行"]],[["sql/cohort_matrix.sql","sql",`WITH f AS (
  SELECT user_id, DATE_FORMAT(MIN(login_date), "%Y-%m") AS cohort
  FROM login_log GROUP BY user_id
),
l AS (
  SELECT f.cohort, f.user_id,
         TIMESTAMPDIFF(DAY, MIN(l.login_date), l.login_date) AS gap
  FROM f JOIN login_log l ON l.user_id = f.user_id
  GROUP BY f.cohort, f.user_id, l.login_date
)
SELECT cohort,
       COUNT(DISTINCT CASE WHEN gap = 0 THEN user_id END) AS d0,
       COUNT(DISTINCT CASE WHEN gap = 1 THEN user_id END) AS d1,
       COUNT(DISTINCT CASE WHEN gap = 7 THEN user_id END) AS d7,
       COUNT(DISTINCT CASE WHEN gap = 30 THEN user_id END) AS d30
FROM l GROUP BY cohort ORDER BY cohort;
`]]],
  ["da-sql-moving-avg","移动平均",["移动平均","7 日均线","滑动窗口均值","rolling avg"],["最近 7 天平均销量","平滑掉每天的波动","做趋势线"],["窗口函数用 ROWS BETWEEN。","窗口边缘的数据不足要处理。"],"AVG(指标) OVER (ORDER BY 日期 ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) 得到 7 日移动平均；数据开头不足 7 天时结果会偏小，可用 ROWS BETWEEN 6 PRECEDING 之外再判断行数或直接忽略前 6 天。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/moving_avg.sql","写入 14 行"]],[["sql/moving_avg.sql","sql",`SELECT dt, amount,
       AVG(amount) OVER (
         ORDER BY dt
         ROWS BETWEEN 6 PRECEDING AND CURRENT ROW
       ) AS ma7,
       AVG(amount) OVER (
         ORDER BY dt
         ROWS BETWEEN 29 PRECEDING AND CURRENT ROW
       ) AS ma30
FROM daily_sales ORDER BY dt;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
`]]],
  ["da-sql-stddev","标准差看波动",["标准差","方差","波动幅度","数据离散度"],["哪个门店营业额波动大","看销量稳不稳","指标的离散程度"],["标准差和量纲一致，方差不是。","样本少时差异会被放大。"],"用 STDDEV(指标) OVER (PARTITION BY 组) 或聚合 STDDEV(指标) 衡量波动；比较两组波动大小时先看量级，量级差异大可用变异系数 CV=标准差/均值 更公平。",[[["标准差和量纲一致，方差不是。","样本少时差异会被放大。"],"用 STDDEV(指标) OVER (PARTITION BY 组) 或聚合 STDDEV(指标) 衡量波动；比较两组波动大小时先看量级，量级差异大可用变异系数 CV=标准差/均值 更公平。"],[["均值本身很小。"],"直接比标准差会误判，改用变异系数 CV；另外若数据有明显趋势，先去趋势再看残差的波动，否则趋势会被当成波动。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/stddev_demo.sql","写入 14 行"]],[["sql/stddev_demo.sql","sql",`SELECT store_id,
       AVG(amount) AS avg_amount,
       STDDEV(amount) AS std_amount,
       ROUND(STDDEV(amount) / NULLIF(AVG(amount), 0), 3) AS cv
FROM daily_sales
GROUP BY store_id
ORDER BY cv DESC;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
-- 若数据量过大，改为按天循环执行
-- 输出前先用 COUNT(*) 校验量级
`]]],
  ["da-sql-outlier","3σ 异常检测",["异常值检测","三倍标准差","离群点过滤","数据质检"],["找出偏离正常范围的订单","自动标记异常数据","质检脚本思路"],["先算均值和标准差。","正负 3σ 外的概率约千分之三。"],"用 AVG 和 STDDEV 算出上下界 mean±3*std，落在外面的记录标为异常；数据明显偏态时改用中位数和四分位距 IQR（Q3+1.5*IQR）更稳。",[[["先算均值和标准差。","正负 3σ 外的概率约千分之三。"],"用 AVG 和 STDDEV 算出上下界 mean±3*std，落在外面的记录标为异常；数据明显偏态时改用中位数和四分位距 IQR（Q3+1.5*IQR）更稳。"],[["数据有强烈季节性。"],"不要直接对全量算 3σ，先按同星期几或同月份分组再算界限，否则周末高峰会被误判为异常。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/outlier.sql","写入 18 行"]],[["sql/outlier.sql","sql",`WITH stat AS (
  SELECT AVG(amount) AS mu, STDDEV(amount) AS sigma
  FROM orders
)
SELECT o.*,
       CASE WHEN o.amount > s.mu + 3*s.sigma
              OR o.amount < s.mu - 3*s.sigma
            THEN "异常" ELSE "正常" END AS flag
FROM orders o CROSS JOIN stat s
WHERE o.amount > s.mu + 3*s.sigma
   OR o.amount < s.mu - 3*s.sigma;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
`]]],
  ["da-sql-index","索引加速慢查询",["索引优化","慢查询","加索引","查询提速"],["这条 SQL 跑了十秒","怎么给字段加索引","where 条件字段要不要索引"],["索引建在过滤和关联字段上。","联合索引讲究最左前缀。"],"先看 WHERE、JOIN、ORDER BY 用到的列，给过滤选择性高的列建索引；联合索引按最左前缀设计，顺序是等值列在前、范围列在后。索引不是越多越好，写入会变慢且占空间。",[[["索引建在过滤和关联字段上。","联合索引讲究最左前缀。"],"先看 WHERE、JOIN、ORDER BY 用到的列，给过滤选择性高的列建索引；联合索引按最左前缀设计，顺序是等值列在前、范围列在后。索引不是越多越好，写入会变慢且占空间。"],[["加了索引还是慢。"],"用 EXPLAIN 确认是否真的走了索引，再检查是否发生了隐式类型转换或函数包裹列，这两种情况都会让索引失效。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/add_index.sql","写入 12 行"]],[["sql/add_index.sql","sql",`-- 为常用过滤与关联列建索引
CREATE INDEX idx_orders_uid_dt
  ON orders(user_id, created_at);

CREATE INDEX idx_orders_status
  ON orders(status);

-- 覆盖索引：把查询列也带上，减少回表
CREATE INDEX idx_orders_cover
  ON orders(user_id, status, amount);
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
`]]],
  ["da-sql-explain","EXPLAIN 看执行计划",["explain","执行计划","全表扫描","type 字段"],["这条 sql 为什么这么慢","怎么看有没有走索引","explain 结果怎么看"],["重点看 type、key、rows。","ALL 表示全表扫描，通常要优化。"],"在 SQL 前加 EXPLAIN，重点看 type（ALL 是全表扫描，ref/range 较好）、key（实际用的索引）、rows（预估扫描行数）。 Extra 出现 Using filesort 或 Using temporary 说明排序或临时表有开销。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Bash","mysql -e \"explain select ...\"","查看执行计划"]],[["sql/explain_read.md","markdown",`# EXPLAIN 关键字段

type：访问类型
- ALL 全表扫描，最需要优化
- index 全索引扫描
- range 索引范围扫描
- ref 索引等值匹配
- const 主键等值，最优

key：实际使用的索引。

rows：预估扫描行数，越小越好。

Extra：
- Using index 覆盖索引，好
- Using where 回表过滤
- Using filesort 额外排序，警惕
- Using temporary 使用临时表，警惕
`]]],
  ["da-sql-coalesce","空值兜底",["coalesce","null 处理","空值替换","ifnull"],["空值参与计算结果变 null","把 null 显示成 0","多个字段取第一个非空"],["NULL 参与运算会传染。","COALESCE 可接多个参数。"],"用 COALESCE(字段, 0) 把空值替换成默认值，MySQL 也可用 IFNULL；多字段取值时 COALESCE(a,b,c) 返回第一个非空。注意不要用空字符串和 NULL 混用，统一口径很重要。",[[["NULL 参与运算会传染。","COALESCE 可接多个参数。"],"用 COALESCE(字段, 0) 把空值替换成默认值，MySQL 也可用 IFNULL；多字段取值时 COALESCE(a,b,c) 返回第一个非空。注意不要用空字符串和 NULL 混用，统一口径很重要。"],[["对方分不清 NULL 和空串。"],"先跑一个统计：分别 COUNT NULL、空串和 0，看清数据现状；清洗时统一成一种，比如都转 NULL，后续计算和展示才不会互相矛盾。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/null_fix.sql","写入 14 行"]],[["sql/null_fix.sql","sql",`SELECT id,
       COALESCE(amount, 0) AS amount,
       COALESCE(NULLIF(name, ""), "未知") AS name
FROM orders;

UPDATE orders SET amount = 0 WHERE amount IS NULL;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
-- 若数据量过大，改为按天循环执行
-- 输出前先用 COUNT(*) 校验量级
-- 该查询只读，不会修改业务表
`]]],
  ["da-sql-group-concat","多行拼成一串",["group_concat","string_agg","把多行拼成一串","逗号拼接"],["把一个人的多个标签连起来","同组 id 合成一行","拼接字符串"],["MySQL 用 GROUP_CONCAT。","PostgreSQL 用 STRING_AGG。"],"MySQL 用 GROUP_CONCAT(字段 ORDER BY 字段 SEPARATOR \",\") 把同组多行拼成一个字符串；PostgreSQL 用 STRING_AGG(字段, \",\")。要注意分组内过长可能被截断，必要时调大 group_concat_max_len。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/group_concat.sql","写入 12 行"]],[["sql/group_concat.sql","sql",`-- MySQL
SELECT user_id,
       GROUP_CONCAT(tag ORDER BY tag SEPARATOR ",") AS tags
FROM user_tag
GROUP BY user_id;

-- PostgreSQL
SELECT user_id, STRING_AGG(tag, "," ORDER BY tag) AS tags
FROM user_tag GROUP BY user_id;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
`]]],
  ["da-sql-date-trunc","按周月聚合时间",["date_trunc","按周统计","月份截断","时间粒度"],["按自然周汇总","不按月份算","时间戳转月份"],["先截断到目标粒度再分组。","不同库函数名不同。"],"PostgreSQL 用 date_trunc(\"month\", ts)，MySQL 用 DATE_FORMAT(ts, \"%Y-%m\")，Hive 用 trunc(ts, \"MM\")；先把时间截成统一粒度再 GROUP BY，避免同一周期被拆成两条。",[[["先截断到目标粒度再分组。","不同库函数名不同。"],"PostgreSQL 用 date_trunc(\"month\", ts)，MySQL 用 DATE_FORMAT(ts, \"%Y-%m\")，Hive 用 trunc(ts, \"MM\")；先把时间截成统一粒度再 GROUP BY，避免同一周期被拆成两条。"],[["想按自然周一开始。"],"用 date_trunc(\"week\", ts)（PostgreSQL）或 DATE_SUB(ts, INTERVAL WEEKDAY(ts) DAY)（MySQL），把日期归到周一再分组，符合业务周口径。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/date_grain.sql","写入 14 行"]],[["sql/date_grain.sql","sql",`-- PostgreSQL 按月
SELECT date_trunc("month", created_at) AS mon,
       COUNT(*) AS cnt
FROM orders
GROUP BY 1 ORDER BY 1;

-- MySQL 按周一
SELECT DATE_SUB(created_at, INTERVAL WEEKDAY(created_at) DAY) AS wk,
       SUM(amount) AS amt
FROM orders
GROUP BY 1 ORDER BY 1;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
`]]],
  ["da-sql-distinct-count","去重计数",["count distinct","去重人数","uv 统计","唯一访客"],["统计独立访客数","有多少个不同设备","去重后的人数"],["COUNT(DISTINCT x) 会去重。","多个去重维度要嵌套或改写。"],"COUNT(DISTINCT user_id) 统计唯一用户；同时按天和设备去重可写 COUNT(DISTINCT CONCAT(dt, uid))，或先在子查询里 GROUP BY 去重再 COUNT。大数据量下精确去重代价高，可用近似算法。",[[["COUNT(DISTINCT x) 会去重。","多个去重维度要嵌套或改写。"],"COUNT(DISTINCT user_id) 统计唯一用户；同时按天和设备去重可写 COUNT(DISTINCT CONCAT(dt, uid))，或先在子查询里 GROUP BY 去重再 COUNT。大数据量下精确去重代价高，可用近似算法。"],[["数据量很大。"],"COUNT(DISTINCT) 在大表上很贵，可用 HyperLogLog 近似去重（如 Redis PFCOUNT 或数据库近似函数），误差一般在 1% 到 2%，报表要标注「近似」。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/uv.sql","写入 14 行"]],[["sql/uv.sql","sql",`SELECT dt,
       COUNT(*) AS pv,
       COUNT(DISTINCT device_id) AS uv
FROM page_view
GROUP BY dt ORDER BY dt;

-- 多维度组合去重
SELECT dt, COUNT(DISTINCT user_id, channel) AS uc
FROM page_view GROUP BY dt;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
`]]],
  ["da-metric-dau","DAU 与 MAU 口径",["dau 定义","日活口径","月活 mau","活跃用户怎么算"],["日活到底算登录还是启动","MAU 怎么统计","活跃口径和运营对不上"],["先定活跃行为，再定主体。","口径写清「谁」和「做什么」。"],"DAU 一般指当日有过关键行为的去重用户数，主体要明确是账号还是设备；MAU 同理按月去重。两份报表不一致，多数是分母主体不同或是否包含游客的差异，先把定义写进文档再对数。",[[["先定活跃行为，再定主体。","口径写清「谁」和「做什么」。"],"DAU 一般指当日有过关键行为的去重用户数，主体要明确是账号还是设备；MAU 同理按月去重。两份报表不一致，多数是分母主体不同或是否包含游客的差异，先把定义写进文档再对数。"],[["对方把启动当活跃。"],"启动只能算打开率类指标，不等同活跃。若业务确实以启动为活跃，需在指标名里注明「启动口径」，避免和注册用户的活跃混淆。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/指标口径.md","写入 20 行"]],[["docs/指标口径.md","markdown",`# DAU 口径

主体：登录账号（不含游客）
行为：完成一次有效会话（停留 >= 3 秒）
去重：按账号 ID 去重
周期：自然日 00:00 - 24:00

MAU：
同一自然月内满足日活条件的去重账号数。

易混点：
- 启动次数不等于活跃用户数。
- 跨端登录按账号合并。
- 时区统一为 UTC+8。
> 备注：以上口径需与数据团队确认后固化。
`]]],
  ["da-metric-new-user","新增用户口径",["新增用户定义","新客判定","设备号还是账号","首启用户统计"],["什么样算新增","换手机还算新客吗","新增按什么去重"],["先选唯一标识，再定首次行为。","设备和账号各有适用场景。"],"新增通常指首次触发关键行为的去重主体：用设备号适合未登录场景，用账号适合登录后场景，两者不可混算。还要明确卸载重装、多设备登录是否算新增，并写入口径文档。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/new_user.sql","写入 16 行"]],[["sql/new_user.sql","sql",`-- 按账号判定新增
SELECT u.user_id, MIN(e.event_date) AS first_day
FROM event_log e
JOIN users u ON u.user_id = e.user_id
GROUP BY u.user_id;

-- 统计每日新增
SELECT first_day, COUNT(*) AS new_users
FROM (
  SELECT user_id, MIN(event_date) AS first_day
  FROM event_log GROUP BY user_id
) t
GROUP BY first_day ORDER BY first_day;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
`]]],
  ["da-metric-retention-def","留存率口径定义",["留存率定义","分母口径","第 n 日留存","回流算不算留存"],["留存分母用什么","第 7 日留存怎么算","回流用户算留存吗"],["分母必须是同期新增。","回流与留存是两个概念。"],"第 N 日留存 = 某日新增用户中在第 N 天仍有行为的占比，分母固定为这批新增用户数。回流指历史活跃但近期流失的用户回来，不应计入留存；如果业务把回流也算，需要在指标名里明确标注。",[[["分母必须是同期新增。","回流与留存是两个概念。"],"第 N 日留存 = 某日新增用户中在第 N 天仍有行为的占比，分母固定为这批新增用户数。回流指历史活跃但近期流失的用户回来，不应计入留存；如果业务把回流也算，需要在指标名里明确标注。"],[["对方想区分新增留存和活跃留存。"],"新增留存看首登后第 N 天，活跃留存看当期活跃用户在下一周期是否活跃；两者分母不同，建议在数据字典里并列写清，别共用「留存率」一个名字。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/retention_def.md","写入 16 行"]],[["docs/retention_def.md","markdown",`# 留存率口径

新增留存（第 N 日）：
分母 = 某日新增用户数
分子 = 该批用户在第 N 天有行为的数量

活跃留存（周期）：
分母 = 本期活跃用户数
分子 = 本期活跃且下期仍活跃的数量

回流：
历史活跃、连续 30 天未活跃后再次活跃，
单独统计，不计入留存。

注意：N 从 0 还是 1 开始要注明。
`]]],
  ["da-metric-cvr-def","转化率口径",["转化率定义","下单转化率","转化分母","步骤转化口径"],["转化率分母是访问还是曝光","下单转化怎么算","每步转化和整体转化差别"],["先定漏斗起点，分母就定了。","各步骤转化相乘才等于整体转化。"],"转化率 = 达成目标行为的主体数 / 漏斗起点的主体数，起点可以是曝光、点击或访问，必须写明；步骤之间转化率相乘得到整体转化。不同团队常用起点不同，对数时先对齐起点。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/cvr_def.sql","写入 14 行"]],[["sql/cvr_def.sql","sql",`SELECT dt,
       COUNT(DISTINCT visit_uid) AS visitors,
       COUNT(DISTINCT pay_uid) AS payers,
       ROUND(COUNT(DISTINCT pay_uid) * 100.0
             / NULLIF(COUNT(DISTINCT visit_uid), 0), 2) AS cvr
FROM user_journey
GROUP BY dt ORDER BY dt;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
-- 若数据量过大，改为按天循环执行
-- 输出前先用 COUNT(*) 校验量级
`]]],
  ["da-metric-exposure","曝光点击与完读",["曝光量口径","点击率计算","完读率","有效曝光"],["点击率分母是曝光还是展示","完读率怎么定义","刷出来的曝光算不算"],["曝光要先过滤无效流量。","点击率分母通常用有效曝光。"],"曝光量按实际下发且被渲染的次数计，需剔除机器流量与误触；点击率 = 点击数 / 有效曝光。完读率要定义读完阈值，比如停留超过内容时长或滑到底部，不同内容类型阈值应分开设置。",[[["曝光要先过滤无效流量。","点击率分母通常用有效曝光。"],"曝光量按实际下发且被渲染的次数计，需剔除机器流量与误触；点击率 = 点击数 / 有效曝光。完读率要定义读完阈值，比如停留超过内容时长或滑到底部，不同内容类型阈值应分开设置。"],[["对方关心素材效果对比。"],"点击率只在同资源位、同时段比较才有意义；跨位置比较会被位置偏差污染，最好看分层后的组内对比或做 AB。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/ctr.sql","写入 14 行"]],[["sql/ctr.sql","sql",`SELECT material_id,
       SUM(impression) AS imp,
       SUM(click) AS clk,
       ROUND(SUM(click) * 100.0 / NULLIF(SUM(impression), 0), 2) AS ctr
FROM material_log
WHERE dt = "2025-06-01"
GROUP BY material_id
ORDER BY ctr DESC;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
-- 若数据量过大，改为按天循环执行
`]]],
  ["da-metric-duration","人均时长口径",["人均时长","使用时长统计","停留时长","时长去重"],["人均时长怎么算平均","一次会话多次心跳怎么算","时长包不包含后台"],["先定会话边界。","异常长时长要做截断。"],"人均时长 = 总有效时长 / 活跃用户数，会话时长由最后一次心跳减第一次启动得出，超时未上报要设上限（如 30 分钟）视为会话结束；后台时间一般不计入。口径统一后再做趋势对比。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/duration_def.md","写入 14 行"]],[["docs/duration_def.md","markdown",`# 人均时长口径

会话划分：
相邻两次行为间隔 > 30 分钟则切分为新会话。

单次时长：
末次行为时间 - 首次行为时间

有效时长：
去除后台时间与挂起时间

人均时长：
有效总时长 / 活跃用户数（非会话数）

异常处理：
单次 > 4 小时按 4 小时截断。
`]]],
  ["da-metric-arpu","ARPU 与 LTV",["arpu","ltv 计算","用户价值","人均收入"],["ARPU 除以什么人数","LTV 怎么估算","用户生命周期价值"],["ARPU 看短期，LTV 看全周期。","LTV 预测需要留存曲线。"],"ARPU = 收入 / 活跃用户数（或付费用户数，需注明）；LTV 通常用「平均单用户月收入 × 毛利率 × 预计留存月数」估算，或用历史 cohort 的累计收入外推。两个数放一起能判断投放回本周期。",[[["ARPU 看短期，LTV 看全周期。","LTV 预测需要留存曲线。"],"ARPU = 收入 / 活跃用户数（或付费用户数，需注明）；LTV 通常用「平均单用户月收入 × 毛利率 × 预计留存月数」估算，或用历史 cohort 的累计收入外推。两个数放一起能判断投放回本周期。"],[["对方只有几个月数据。"],"样本期太短时别硬算 LTV，用已有 cohort 的累计收入做保守估计，并标注假设的留存衰减；等数据积累到足够周期再更新。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/arpu.sql","写入 14 行"]],[["sql/arpu.sql","sql",`SELECT DATE_FORMAT(pay_date, "%Y-%m") AS mon,
       SUM(amount) AS revenue,
       COUNT(DISTINCT user_id) AS payers,
       ROUND(SUM(amount) / NULLIF(COUNT(DISTINCT user_id), 0), 2) AS arpu
FROM orders
GROUP BY 1 ORDER BY 1;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
-- 若数据量过大，改为按天循环执行
-- 输出前先用 COUNT(*) 校验量级
-- 该查询只读，不会修改业务表
`]]],
  ["da-metric-gross-margin","毛利率计算",["毛利率","毛利计算","成本拆分","净利率区别"],["毛利率用含税还是不含税","毛利怎么拆到单品","净利和毛利差在哪"],["口径统一含不含税和费用。","毛利率不含期间费用。"],"毛利率 =（营业收入 - 营业成本）/ 营业收入，成本只含直接成本，不含销售和管理费用，所以和净利率不是一回事。含税与否要统一，跨平台比价时必须用同一口径。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/毛利率.xlsx","写入 8 行公式"]],[["excel/毛利率.xlsx","excel",`假设 B 列收入、C 列成本：

单位毛利：
=C2-B2 的反向，应为 B2-C2

毛利率：
=(B2-C2)/B2

多品综合毛利率：
=SUM(B2:B100-C2:C100)/SUM(B2:B100)

注意：
成本不含运费以外的期间费用时需注明。
说明：公式以 Excel 365 为例，低版本可能需数组公式。
把公式填入首行后向下拖拽填充。
`]]],
  ["da-metric-refund-rate","退款率口径",["退款率","退款金额占比","退货口径","退款时效"],["退款率按金额还是笔数","部分退款怎么算","退款率多少算正常"],["按金额还是笔数要先定。","部分退款要按金额折算。"],"退款率可按金额或笔数统计：金额口径 = 退款金额 / 成交金额，笔数口径 = 退款订单数 / 成交订单数；部分退款按实际退款金额计。两个口径不可混用，汇报时必须标注。",[[["按金额还是笔数要先定。","部分退款要按金额折算。"],"退款率可按金额或笔数统计：金额口径 = 退款金额 / 成交金额，笔数口径 = 退款订单数 / 成交订单数；部分退款按实际退款金额计。两个口径不可混用，汇报时必须标注。"],[["想看退款趋势找原因。"],"把退款按原因分类（质量问题、物流、拍错）分别统计率，并叠加品类和时段维度；单纯的总退款率很难指导行动。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/refund_rate.sql","写入 14 行"]],[["sql/refund_rate.sql","sql",`SELECT dt,
       SUM(pay_amount) AS gmv,
       SUM(refund_amount) AS refund,
       ROUND(SUM(refund_amount) * 100.0
             / NULLIF(SUM(pay_amount), 0), 2) AS refund_rate
FROM order_daily
GROUP BY dt ORDER BY dt;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
-- 若数据量过大，改为按天循环执行
-- 输出前先用 COUNT(*) 校验量级
`]]],
  ["da-metric-inventory-turn","库存周转分析",["库存周转率","周转天数","动销率","滞销判定"],["周转率越高越好吗","动销怎么算","哪些货算滞销"],["周转率分母用平均库存。","要结合品类特性看。"],"库存周转率 = 期间出货成本 / 平均库存余额，周转天数 = 天数 / 周转率。动销率 = 有销售的 SKU 数 / 在库 SKU 数。滞销通常按「连续 N 天零销量且库存>0」判定，N 按品类周转特性设定。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/inventory_turn.sql","写入 16 行"]],[["sql/inventory_turn.sql","sql",`SELECT sku_id,
       SUM(out_qty * cost) AS cogs,
       AVG(stock_qty * cost) AS avg_stock,
       ROUND(SUM(out_qty * cost) / NULLIF(AVG(stock_qty * cost), 0), 2) AS turn_rate,
       ROUND(365 / NULLIF(SUM(out_qty * cost) / NULLIF(AVG(stock_qty * cost), 0), 0), 1) AS days
FROM inventory_daily
GROUP BY sku_id ORDER BY days DESC;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
-- 若数据量过大，改为按天循环执行
-- 输出前先用 COUNT(*) 校验量级
`]]],
  ["da-metric-nps","NPS 计算方法",["nps","净推荐值","推荐者比例","贬损者"],["nps 怎么算出来","问卷 0 到 10 怎么分组","nps 多少算好"],["0 到 6 贬损，7 到 8 中立，9 到 10 推荐。","结果是差值不是百分比均值。"],"NPS = 推荐者占比 - 贬损者占比，取值 -100 到 100。只凭一道题回收时要注意样本偏差，最好配合「为什么给这个分」的开放题一起解读，并保证每次调查口径一致才能追踪趋势。",[[["0 到 6 贬损，7 到 8 中立，9 到 10 推荐。","结果是差值不是百分比均值。"],"NPS = 推荐者占比 - 贬损者占比，取值 -100 到 100。只凭一道题回收时要注意样本偏差，最好配合「为什么给这个分」的开放题一起解读，并保证每次调查口径一致才能追踪趋势。"],[["对方只有一个分数。"],"单题 NPS 颗粒度太粗，建议至少补一道驱动因素题（速度、价格、服务），否则知道分数却不知道改哪里。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/nps.py","写入 18 行"]],[["scripts/nps.py","python",`import pandas as pd

df = pd.read_excel("survey_nps.xlsx")
score = df["score"].dropna()

promoter = (score >= 9).mean()
passive = ((score >= 7) & (score <= 8)).mean()
detractor = (score <= 6).mean()
nps = round((promoter - detractor) * 100, 1)

print("推荐者:", round(promoter * 100, 1))
print("中立者:", round(passive * 100, 1))
print("贬损者:", round(detractor * 100, 1))
print("NPS:", nps)
# 参数说明：输入路径可按实际环境调整
`]]],
  ["da-metric-decompose","指标拆解",["指标拆解","公式树","杜邦分析","增长归因"],["GMV 掉了要怎么拆","把营收拆成几个因子","指标怎么层层分解"],["先写成乘除关系式。","拆解顺序按业务链路走。"],"把核心指标写成公式树，例如 GMV = 用户数 × 转化率 × 客单价，再对每个因子继续拆；定位问题时逐层算贡献度，找出变化最大的那一支。拆解要保证各因子尽量独立，避免重复计数。",[[["先写成乘除关系式。","拆解顺序按业务链路走。"],"把核心指标写成公式树，例如 GMV = 用户数 × 转化率 × 客单价，再对每个因子继续拆；定位问题时逐层算贡献度，找出变化最大的那一支。拆解要保证各因子尽量独立，避免重复计数。"],[["对方想一次性拆到底。"],"拆到可执行的抓手那一层就停，再往下会变成噪音；每层保留 2 到 3 个主要因子，其余归入「其他」。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/gmv_tree.md","写入 16 行"]],[["docs/gmv_tree.md","markdown",`# GMV 拆解

GMV
= 用户数 x 转化率 x 客单价
= (新客 + 老客) x 转化率 x 客单价
= 用户数 x (下单数 / 访问数) x (GMV / 下单数)

定位步骤：
1. 算各因子同比变化。
2. 用连环替代法估算贡献。
3. 优先看贡献最大的因子。

注意：因子之间要尽量正交。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
`]]],
  ["da-metric-north-star","北极星指标",["北极星指标","核心指标选择","north star","指标过多"],["公司该盯哪个核心指标","指标太多抓不住重点","怎么定北极星"],["选能反映用户获得价值的指标。","它要能指导日常工作。"],"北极星指标要同时满足三件事：反映用户核心价值、与公司收入强相关、能被团队动作影响。候选指标做列表打分，选一个主指标，其余作为输入指标和护栏指标，避免多头管理。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/north_star.md","写入 14 行"]],[["docs/north_star.md","markdown",`# 北极星指标筛选

候选：
- 月活跃用户数
- 完成核心动作的用户数
- 付费用户数
- 内容消费时长

评估维度：
1. 是否反映用户价值
2. 是否与收入相关
3. 是否可被团队影响
4. 是否可稳定度量

原则：只选一个主指标。
其余进入输入指标清单。
`]]],
  ["da-metric-doc","指标口径文档",["指标口径文档","数据字典","指标定义模板","口径对齐"],["帮我把指标定义写下来","口径文档该包含什么","怎么避免同名不同义"],["文档要能被机器和人都读懂。","每个指标要有唯一负责人。"],"指标口径文档至少写清：名称、英文标识、业务定义、计算公式、数据来源、统计周期、去重主体、负责人和版本记录。同名不同义的指标必须加前缀区分，并定期评审清理。",[[["文档要能被机器和人都读懂。","每个指标要有唯一负责人。"],"指标口径文档至少写清：名称、英文标识、业务定义、计算公式、数据来源、统计周期、去重主体、负责人和版本记录。同名不同义的指标必须加前缀区分，并定期评审清理。"],[["需求方只想看一页纸。"],"做两层：一页纸速查表给业务，完整口径文档给数据开发；速查表只放名称、定义、更新时间，细节链接回主文档。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/metric_template.md","写入 18 行"]],[["docs/metric_template.md","markdown",`# 指标定义模板

指标名称：
英文名称：
业务定义：
计算公式：
数据来源表：
统计粒度：时间 / 主体 / 渠道
去重逻辑：
过滤条件：
负责人：
生效版本：
变更记录：

规则：
- 一个指标只有一个主口径。
- 同名不同义必须改名。
- 变更需同步下游报表。
`]]],
  ["da-metric-tracking","埋点规范",["埋点规范","事件命名","埋点缺失","口径不一致"],["埋点事件怎么命名","上报漏了怎么发现","客户端和服务端口径不一样"],["先定命名规范再开发。","埋点问题要在上线前验收。"],"事件命名建议「对象_动作_结果」结构，属性名全小写下划线，枚举值提前约定；上线前用抓包工具逐条验收，线上再做事件量环比监控，异常下跌时先怀疑埋点而不是业务。",[[["先定命名规范再开发。","埋点问题要在上线前验收。"],"事件命名建议「对象_动作_结果」结构，属性名全小写下划线，枚举值提前约定；上线前用抓包工具逐条验收，线上再做事件量环比监控，异常下跌时先怀疑埋点而不是业务。"],[["事件太多难以管理。"],"建立事件台账，每个事件标明用途、负责人、是否必报；临时事件设置过期时间，到期评估后决定保留还是下线。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/tracking_spec.md","写入 16 行"]],[["docs/tracking_spec.md","markdown",`# 埋点规范要点

命名：object_action_result
示例：order_submit_success

属性规范：
- 全小写 + 下划线
- 枚举值提前登记
- 禁止拼接字符串

上报要求：
- 关键事件需校验参数完整性
- 失败要有重试

验收：
- 测试环境逐条比对
- 上线首日核对事件量级
- 周度监控事件量波动
`]]],
  ["da-metric-reconcile","数据对不上排查",["数据对不上","两个报表数字不同","口径差异排查","数据核对"],["为什么两边 GMV 不一样","报表和数据库对不上","差异是怎么产生的"],["先确认范围，再确认口径。","差异分类比追责更重要。"],"排查顺序：先对总数再对明细；先确认时间范围、过滤条件是否一致，再看去重主体和指标定义，最后才怀疑数据延迟或丢失。把差异分成口径差、时间差、数据质量三类，分别处理并留下核对记录。",[[["先确认范围，再确认口径。","差异分类比追责更重要。"],"排查顺序：先对总数再对明细；先确认时间范围、过滤条件是否一致，再看去重主体和指标定义，最后才怀疑数据延迟或丢失。把差异分成口径差、时间差、数据质量三类，分别处理并留下核对记录。"],[["双方都觉得自己对。"],"用同一份原始明细各自复算一遍，让两边的口径在同一批数据上对齐；找出分歧点后写成案例，纳入口径文档，避免下次重复争论。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/reconcile.py","写入 20 行"]],[["scripts/reconcile.py","python",`import pandas as pd

a = pd.read_sql("SELECT dt, SUM(amount) s FROM orders GROUP BY dt", db_a)
b = pd.read_sql("SELECT dt, SUM(amount) s FROM orders GROUP BY dt", db_b)
m = a.merge(b, on="dt", suffixes=("_a", "_b"))
m["diff"] = m["s_a"] - m["s_b"]
bad = m[m["diff"].abs() > 0.01]
print("不一致天数:", len(bad))
print(bad.head(20))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-metric-anomaly","指标异动归因",["指标异动","波动归因","数据涨跌原因","异常排查思路"],["DAU 突然掉了","订单涨了很多找原因","怎么向上汇报波动"],["先看数据质量，再看结构。","从大到小逐层下钻。"],"先排除埋点、口径变更和数据延迟，再按维度拆解（渠道、地区、版本、新老用户）找出贡献最大的分组；最后结合同期活动、发版和竞对动作给出解释。结论要写成「现象 + 证据 + 可能原因 + 待验证」。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/anomaly.md","写入 14 行"]],[["docs/anomaly.md","markdown",`# 异动归因模板

1. 确认真实性
- 埋点是否正常
- 口径是否变更
- 数据是否延迟

2. 结构拆解
- 渠道 / 地区 / 版本
- 新老用户 / 高低活

3. 外部因素
- 活动与发版
- 节假日与天气
- 竞对动作

4. 结论格式
现象、证据、假设、验证方式。
`]]],
  ["da-metric-dedup-logic","去重主体选择",["去重逻辑","按设备还是账号","跨端去重","唯一键选择"],["用户数按什么去重","同一个人多设备算几个","登录前后怎么合并"],["取决于业务能不能识别身份。","跨端要尽早打通账号体系。"],"未登录用设备号、登录后用账号，跨端统计优先用账号；同一自然人多设备会被设备口径高估。合并登录前后行为时，用账号优先、设备兜底，并在口径文档里写明切换规则。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/dedup.md","写入 12 行"]],[["docs/dedup.md","markdown",`# 去重主体选择

登录态：账号 ID
未登录：设备 ID
跨端：账号优先，设备兜底

合并规则：
- 同一设备多人登录：按会话归属
- 同一账号多设备：合并为一人

风险：
设备口径会高估新增与活跃。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
`]]],
  ["da-metric-cross-dept","跨部门口径对齐",["跨部门口径","指标同名不同义","和业务对数据","口径会议"],["运营和财务的营收不一样","同一个指标两个部门两个数","怎么组织口径对齐会"],["先找分歧点，再谈统一。","用案例比讲定义有效。"],"会前各自提交指标定义和样例数字，会上用一个具体案例复算，把差异逐条记成「同义、可转换、冲突」三类；冲突项由业务负责人拍板主口径，数据侧负责落地和同步。",[[["先找分歧点，再谈统一。","用案例比讲定义有效。"],"会前各自提交指标定义和样例数字，会上用一个具体案例复算，把差异逐条记成「同义、可转换、冲突」三类；冲突项由业务负责人拍板主口径，数据侧负责落地和同步。"],[["业务坚持自己的口径。"],"允许部门保留派生口径，但必须挂靠在唯一主口径下并注明换算公式；报表标题写清是哪一种，避免对外沟通时再打架。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/alignment.md","写入 12 行"]],[["docs/alignment.md","markdown",`# 口径对齐流程

准备：
双方提交定义 + 样例数。

会议：
用一个案例复算，暴露差异。

分类：
同义 / 可换算 / 冲突

产出：
唯一主口径、派生口径、
负责人、生效日期、公告。

后续：
变更走评审并通知下游。
`]]],
  ["da-metric-tracking-audit","埋点验收方法",["埋点验收","打点检查","上报数据校验","抓包看埋点"],["怎么验证埋点有没有上报","新版本埋点漏了","上线前要检查什么"],["功能验收和数据验收分开做。","用真实操作触发再抓包。"],"验收时按用例逐条操作并用抓包工具查看上报事件名、属性和触发时机，再在数仓按事件名统计当天量级，与预期 PV 对照；缺失或量级异常的事件要当版本缺陷处理，不允许带病上线。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/tracking_check.md","写入 14 行"]],[["docs/tracking_check.md","markdown",`# 埋点验收清单

用例级：
- 事件名与文档一致
- 属性齐全、类型正确
- 触发时机符合预期
- 失败场景有兜底

数据级：
- 当日事件量与用例次数匹配
- 关键属性非空率达标
- 无重复上报

留档：
截图 + 数据查询结果 + 结论。
`]]],
  ["da-metric-report-review","报表需求评审",["报表需求","取数需求","指标需求评审","数据产品化"],["业务提了个报表需求","怎么判断值不值得做","报表需求怎么评审"],["先问使用场景和决策。","能复用就不新建。"],"评审时先问三个问题：谁看、多久看一次、看了做什么决策；再评估数据是否具备、口径是否已有、能否复用现有报表。把结论分成立刻做、排期做、用现有报表替代三类。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/report_review.md","写入 14 行"]],[["docs/report_review.md","markdown",`# 报表需求三问

1. 谁看？多久看一次？
2. 看了做什么决策？
3. 现有报表能否替代？

评估：
- 数据可得性
- 口径成熟度
- 维护成本

结论分类：
立刻做 / 排期做 / 替代方案

原则：
能复用就不新建。
`]]],
  ["da-metric-quality","数据质量监控",["数据质量","完整性检查","及时性监控","数据校验规则"],["怎么发现数据有问题","每天自动检查表","数据质量看哪几方面"],["从完整性、及时性、一致性入手。","监控要能自动告警。"],"数据质量至少监控四件事：总量环比是否异常、关键字段空值率、行数波动、跨表勾稽是否一致；把检查写成每日任务，异常时自动通知负责人，而不是靠人肉发现。",[[["从完整性、及时性、一致性入手。","监控要能自动告警。"],"数据质量至少监控四件事：总量环比是否异常、关键字段空值率、行数波动、跨表勾稽是否一致；把检查写成每日任务，异常时自动通知负责人，而不是靠人肉发现。"],[["规则太多导致告警疲劳。"],"先上少量高价值规则（核心表总量、主键唯一性、关键空值），运行稳定后再逐步增加；每条规则都要有明确接收人。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/quality_check.py","写入 22 行"]],[["scripts/quality_check.py","python",`import pandas as pd

def check(df, name):
    issues = []
    if len(df) == 0:
        issues.append(name + ": 无数据")
    if df["id"].duplicated().any():
        issues.append(name + ": 主键重复")
    null_rate = df["amount"].isna().mean()
    if null_rate > 0.01:
        issues.append(name + ": 金额空值率 " + str(round(null_rate, 3)))
    return issues

orders = pd.read_sql("SELECT * FROM orders WHERE dt = CURRENT_DATE", db)
print("\\n".join(check(orders, "orders")) or "ok")
`]]],
  ["da-metric-lineage","数据血缘梳理",["数据血缘","字段来源","影响范围评估","口径变更通知"],["这个字段是从哪来的","改上游表会影响什么","怎么梳理血缘"],["先画关键链路。","变更前要看影响面。"],"从报表字段反查到源表，记录每一层加工逻辑和依赖关系；改上游前先跑影响分析，列出受影响的下游表和负责人，走变更通知流程。可用元数据工具半自动生成血缘图。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/lineage.md","写入 12 行"]],[["docs/lineage.md","markdown",`# 血缘梳理模板

字段：
直接来源表：
加工逻辑：
上游源表：

下游影响：
- 报表 / 接口 / 模型
- 负责人
- 是否需通知

变更流程：
评估 -> 通知 -> 灰度 -> 复核
> 备注：以上口径需与数据团队确认后固化。
`]]],
  ["da-metric-governance","指标治理与下线",["指标治理","废弃指标","报表下线","减少重复报表"],["报表太多没人看","怎么推动下线旧报表","指标重复建设"],["先盘点使用频率。","下线要给替代方案。"],"按访问量、订阅数和最近打开时间盘点报表，把长期无人访问的标为待下线；先在群里公示并给替代入口，设置一个月缓冲期，确认无人反馈后再下线，同时更新指标目录。",[[["先盘点使用频率。","下线要给替代方案。"],"按访问量、订阅数和最近打开时间盘点报表，把长期无人访问的标为待下线；先在群里公示并给替代入口，设置一个月缓冲期，确认无人反馈后再下线，同时更新指标目录。"],[["业务说只是暂时不用。"],"设置明确的复活条件（如一个月内有真实访问），到期重新评估；对「暂时」类需求保持季度复审，避免僵尸报表堆积。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/report_usage.py","写入 18 行"]],[["scripts/report_usage.py","python",`import pandas as pd

log = pd.read_csv("report_access.csv")
recent = log[log["access_time"] > "2025-05-01"]
stats = recent.groupby("report_id").agg(
    users=("user", "nunique"),
    visits=("report_id", "size"),
)
dead = stats[stats["visits"] < 5].reset_index()
print(dead)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-metric-dim-table","维度表与事实表",["维度表","事实表","星型模型","拉链表"],["什么是维度建模","什么时候用拉链表","事实表怎么设计"],["维度描述业务对象，事实记录事件。","缓慢变化维用拉链。"],"事实表存可加总的度量（金额、次数），维度表存描述属性（用户、商品、地区）。维度属性会随时间变化，历史分析又要保留当时状态时，用拉链表记录生效区间。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/star_schema.md","写入 14 行"]],[["docs/star_schema.md","markdown",`# 星型模型

事实表：
- 外键指向维度
- 度量列可累加
- 粒度单一明确

维度表：
- 代理主键
- 属性列
- 缓慢变化用拉链

拉链表：
start_date / end_date
表示一条属性的生效区间。
`]]],
  ["da-metric-warehouse","数仓分层",["数仓分层","ods dwd dws","宽表设计","指标中台"],["为什么要分层","dws 层放什么","宽表是不是越大越好"],["分层是为了复用和隔离。","宽表以服务场景为准。"],"常见分层：ODS 贴源、DWD 清洗明细、DWS 轻度汇总、ADS 面向应用。分层让口径收敛在上游，下游不重复加工；宽表按主题和使用场景设计，字段不是越多越好。",[[["分层是为了复用和隔离。","宽表以服务场景为准。"],"常见分层：ODS 贴源、DWD 清洗明细、DWS 轻度汇总、ADS 面向应用。分层让口径收敛在上游，下游不重复加工；宽表按主题和使用场景设计，字段不是越多越好。"],[["分层会不会导致链路太长。"],"分层确实会增加开发量，关键是每层有明确职责和复用度量；如果某层没有任何下游，就该合并掉，而不是为了分层而分层。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/layers.md","写入 14 行"]],[["docs/layers.md","markdown",`# 数仓分层

ODS：贴源，保留原始日志
DWD：清洗、退化维度、明细
DWS：按主题轻度汇总
ADS：面向报表与应用

原则：
- 口径在上游统一
- 避免跨层依赖
- 无下游的层合并
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
`]]],
  ["da-metric-self-service","自助取数与分析",["自助分析","取数工具","业务自己查数","bi 工具选型"],["想让业务自己查数","自助 BI 怎么选","怎么减少临时取数"],["先统一语义层。","权限和口径要配套。"],"自助分析的前提是有统一的语义层（指标、维度口径一致），再选支持拖拽和权限管理的 BI 工具；上线前给业务做取数培训并保留数据答疑群，逐步减少临时取数需求。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/bi_select.md","写入 14 行"]],[["docs/bi_select.md","markdown",`# 自助分析落地

前提：
- 统一指标语义层
- 数据权限可控
- 有培训与支持

选型维度：
- 连接数据源能力
- 拖拽易用性
- 权限与审计
- 成本与扩展

衡量成效：
临时取数需求下降比例。
`]]],
  ["da-report-daily","每日报表自动化",["每日报表自动化","定时跑数","每天自动出表","报表脚本化"],["每天早上自动出昨日数据","日报能不能不用手工做","把取数流程自动化"],["先固化 SQL 和口径，再谈自动化。","自动化前先手动跑顺一遍。"],"先把日报的取数逻辑写成参数化脚本：日期变量、SQL、输出路径都配置化；再用 cron 或调度平台定时执行，失败时重试并通知。自动化上线前至少手动跑通三遍不同日期。",[[["先固化 SQL 和口径，再谈自动化。","自动化前先手动跑顺一遍。"],"先把日报的取数逻辑写成参数化脚本：日期变量、SQL、输出路径都配置化；再用 cron 或调度平台定时执行，失败时重试并通知。自动化上线前至少手动跑通三遍不同日期。"],[["上游数据偶尔晚到。"],"给任务加依赖检查，数据未就绪时等待重试而不是直接跑空；同时在报表底部标注数据截止时间，避免误读。"]],null,[["Write","scripts/daily_report.py","写入 28 行"],["Bash","crontab -e","添加每日 08:30 定时"]],[["scripts/daily_report.py","python",`import pandas as pd
from datetime import datetime, timedelta

yesterday = (datetime.now() - timedelta(days=1)).strftime("%Y-%m-%d")
sql = f"""
SELECT dt, channel, SUM(amount) AS amt
FROM orders WHERE dt = "{yesterday}"
GROUP BY dt, channel
"""
df = pd.read_sql(sql, db)
df.to_excel("out/daily_" + yesterday + ".xlsx", index=False)

body = "昨日订单 " + str(len(df)) + " 条渠道汇总已生成"
send_wecom(body)
print(yesterday, len(df))
`]]],
  ["da-report-email","邮件发送报表",["发邮件带附件","smtp 发报表","定时发送邮件","邮件推送数据"],["每周一把报表发到邮箱","带 excel 附件群发","用脚本发邮件"],["凭证放环境变量，别写死在代码里。","收件人分组管理。"],"用 SMTP 库登录邮箱，构造带附件的 MIME 邮件发送；账号密码用环境变量注入，主送和抄送分开配置。发送失败要有重试和日志，避免报表静默丢失。",[[["凭证放环境变量，别写死在代码里。","收件人分组管理。"],"用 SMTP 库登录邮箱，构造带附件的 MIME 邮件发送；账号密码用环境变量注入，主送和抄送分开配置。发送失败要有重试和日志，避免报表静默丢失。"],[["对方用公司邮箱有安全限制。"],"很多公司邮箱禁止第三方客户端直接登录，可改用企业微信/钉钉机器人，或走公司内部邮件网关 API；实现前先确认 IT 政策。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/send_mail.py","写入 24 行"]],[["scripts/send_mail.py","python",`import os
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.base import MIMEBase
from email import encoders

msg = MIMEMultipart()
msg["From"] = os.environ["MAIL_USER"]
msg["To"] = "team@example.com"
msg["Subject"] = "每日经营报表"
with open("out/daily.xlsx", "rb") as f:
    part = MIMEBase("application", "octet-stream")
    part.set_payload(f.read())
encoders.encode_base64(part)
part.add_header("Content-Disposition", "attachment", filename="daily.xlsx")
msg.attach(part)
with smtplib.SMTP_SSL("smtp.example.com", 465) as s:
    s.login(os.environ["MAIL_USER"], os.environ["MAIL_PASS"])
    s.send_message(msg)
print("sent")
`]]],
  ["da-report-bot-push","群机器人推送",["企微群机器人","钉钉推送报表","群里推数据","webhook 告警"],["把日报推到群里","数据异常发到钉钉","机器人定时播报"],["消息要能一眼看懂重点。","频率别太高，避免刷屏。"],"在群里创建机器人拿到 webhook 地址，脚本用 POST 发送 Markdown 消息，正文只放核心结论和关键指标，明细走附件或链接；异常告警另开一个高优先级机器人，避免和日常播报混在一起。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/wecom_push.py","写入 18 行"]],[["scripts/wecom_push.py","python",`import json
import urllib.request

url = "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=xxx"
text = "【日报】昨日 GMV 128.4 万，环比 +3.2%，订单 4210 单。"
payload = {"msgtype": "markdown", "markdown": {"content": text}}
req = urllib.request.Request(
    url, data=json.dumps(payload).encode(),
    headers={"Content-Type": "application/json"},
)
print(urllib.request.urlopen(req).read().decode())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-report-excel-template","Excel 模板自动填充",["模板自动填充","套用报表模板","批量生成 excel","按模板填数"],["每月按固定模板出表","把数据灌进现成的 excel","套模板生成月报"],["模板结构不要轻易改。","用单元格地址映射字段。"],"把模板另存为固定结构，脚本读取数据后按单元格地址写入；公式、样式和列宽全部保留在模板里。字段与地址的映射写在配置文件中，模板改版时只需更新映射。",[[["模板结构不要轻易改。","用单元格地址映射字段。"],"把模板另存为固定结构，脚本读取数据后按单元格地址写入；公式、样式和列宽全部保留在模板里。字段与地址的映射写在配置文件中，模板改版时只需更新映射。"],[["模板经常变。"],"把模板抽成「表头区 + 数据区」两层，数据区起始行写成配置；模板微调时只要起始行不变就不用改代码，改动大时用 openpyxl 先备份模板副本。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/fill_template.py","写入 22 行"]],[["scripts/fill_template.py","python",`from openpyxl import load_workbook
import pandas as pd

wb = load_workbook("templates/monthly.xlsx")
ws = wb["汇总"]
df = pd.read_sql("SELECT * FROM monthly_summary", db)

start = 3
for i, row in enumerate(df.itertuples(index=False), start=start):
    ws.cell(i, 1, row.dept)
    ws.cell(i, 2, float(row.amount))
    ws.cell(i, 3, float(row.target))

wb.save("out/月度报表.xlsx")
print("rows:", len(df))
`]]],
  ["da-report-scheduler","定时任务调度",["cron 定时任务","airflow 调度","任务编排","定时脚本挂掉"],["服务器上定时跑脚本","多个报表有先后依赖","任务失败了怎么知道"],["简单场景用 cron，复杂依赖上调度器。","每个任务都要有超时和告警。"],"单个脚本用 crontab 或 Windows 计划任务即可；多任务有依赖、需要补数和重跑时用 Airflow 这类调度器，把每个任务写成幂等的算子，失败可安全重跑。",[[["简单场景用 cron，复杂依赖上调度器。","每个任务都要有超时和告警。"],"单个脚本用 crontab 或 Windows 计划任务即可；多任务有依赖、需要补数和重跑时用 Airflow 这类调度器，把每个任务写成幂等的算子，失败可安全重跑。"],[["对方不想上重型调度。"],"轻量替代：用一个主脚本串行调用各步骤，配合 cron 触发和失败退出码告警；依赖简单时这样足够，等复杂度真的上来再迁移。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","dag/report_dag.py","写入 20 行"]],[["dag/report_dag.py","python",`from airflow import DAG
from airflow.operators.bash import BashOperator
from datetime import datetime, timedelta

with DAG("daily_report", start_date=datetime(2025, 1, 1),
         schedule="30 8 * * *", catchup=False) as dag:
    extract = BashOperator(task_id="extract", bash_command="python extract.py")
    check = BashOperator(task_id="check", bash_command="python quality.py")
    push = BashOperator(task_id="push", bash_command="python push.py")
    extract >> check >> push
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-report-dashboard","数据大屏自动刷新",["数据大屏","自动刷新看板","大屏数据源","实时大屏"],["做一个实时大屏","会议室屏幕自动展示","大屏多久刷一次"],["先分清实时和准实时。","大屏重点是少而精的指标。"],"大屏的数据源通常来自推送或轮询接口，前端用定时请求刷新；真正的实时场景要走消息队列或 WebSocket。指标控制在 6 个以内，其余放二级页，避免大屏变成流水账。",[[["先分清实时和准实时。","大屏重点是少而精的指标。"],"大屏的数据源通常来自推送或轮询接口，前端用定时请求刷新；真正的实时场景要走消息队列或 WebSocket。指标控制在 6 个以内，其余放二级页，避免大屏变成流水账。"],[["对方要求秒级刷新。"],"秒级刷新对后端压力大，先用 30 秒轮询验证需求是否必要；确需实时再接消息队列推送，并评估数据源的承载能力。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","web/dashboard.html","写入 20 行"]],[["web/dashboard.html","html",`<div id="board">
  <div class="card"><span>今日 GMV</span><b id="gmv">--</b></div>
  <div class="card"><span>订单数</span><b id="orders">--</b></div>
</div>
<script>
function refresh() {
  fetch("/api/today").then(r => r.json()).then(d => {
    document.getElementById("gmv").textContent = d.gmv;
    document.getElementById("orders").textContent = d.orders;
  });
}
refresh();
setInterval(refresh, 30000);
</script>
<!-- 图表容器尺寸可按页面布局调整 -->
`]]],
  ["da-report-version","报表版本管理",["报表版本","口径变更记录","报表迭代","报表版本回退"],["报表改版怎么留痕","历史口径去哪查","改错了能回退吗"],["每次改动都留版本号。","历史口径要能复现。"],"给报表定义语义化版本号，每次口径或结构变更记录版本、变更内容、生效日期和负责人；历史数据保留上一版口径的计算结果，避免回溯时数字对不上。回滚时直接切回旧版脚本和口径。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/version_log.md","写入 12 行"]],[["docs/version_log.md","markdown",`# 版本记录

v1.3.0 2025-06-01
- 新增退款率指标，口径见指标文档。

v1.2.1 2025-05-10
- 修复时区导致的跨天误差。

v1.2.0 2025-04-01
- 变更新增用户定义为账号口径。

回滚方式：
切换到对应 tag 的脚本与配置。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
`]]],
  ["da-report-reconcile-check","报表勾稽核对",["报表勾稽","自动对账","表间核对","平衡校验"],["几张表加起来对不上","自动检查报表平不平","总分关系校验"],["先定义勾稽关系。","差异阈值要合理。"],"把报表间的等式关系写成校验规则，例如总销售额等于各渠道之和、期末库存等于期初加入库减出库；每次跑完报表自动核对，超阈值就阻断发布并通知。规则本身也要随口径变更维护。",[[["先定义勾稽关系。","差异阈值要合理。"],"把报表间的等式关系写成校验规则，例如总销售额等于各渠道之和、期末库存等于期初加入库减出库；每次跑完报表自动核对，超阈值就阻断发布并通知。规则本身也要随口径变更维护。"],[["差异总是很小但存在。"],"先确认是不是四舍五入造成的尾差，再决定是忽略还是修数据；对金额类报表建议统一以分为单位计算，减少小数误差。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/check_balance.py","写入 20 行"]],[["scripts/check_balance.py","python",`import pandas as pd

total = pd.read_sql("SELECT SUM(amount) v FROM orders", db)["v"][0]
parts = pd.read_sql("SELECT SUM(amount) v FROM orders GROUP BY channel", db)
gap = abs(total - parts["v"].sum())

assert gap < 0.01, "渠道汇总与总额不符，差异 " + str(gap)
stock_end = pd.read_sql("SELECT SUM(end_qty) v FROM stock", db)["v"][0]
calc = begin + inbound - outbound
assert abs(stock_end - calc) <= 2, "库存勾稽异常"
print("ok")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-report-alert","数据异常自动告警",["数据告警","越界即时提醒","波动提醒","自动通知"],["指标掉了自动提醒我","设置报警阈值","异常波动及时知道"],["阈值要有业务含义。","告警要分级，避免狼来了。"],"给核心指标设同比环比阈值和绝对值阈值，超出后按级别推送到不同渠道；同时加同环比突变检测（如波动超过三个标准差）。告警规则要定期回顾，删掉长期无效的规则。",[[["阈值要有业务含义。","告警要分级，避免狼来了。"],"给核心指标设同比环比阈值和绝对值阈值，超出后按级别推送到不同渠道；同时加同环比突变检测（如波动超过三个标准差）。告警规则要定期回顾，删掉长期无效的规则。"],[["告警太多没人看。"],"把告警合并成日报摘要，只有影响决策的异常才实时推送；同一问题在恢复前只提醒一次，避免重复打扰。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/alert.py","写入 22 行"]],[["scripts/alert.py","python",`import pandas as pd

cur = pd.read_sql("SELECT SUM(amount) v FROM orders WHERE dt = CURRENT_DATE", db)["v"][0]
base = pd.read_sql("SELECT AVG(amount) a, STDDEV(amount) s FROM orders WHERE dt >= CURRENT_DATE - 7", db)
a, s = base["a"][0], base["s"][0]

if abs(cur - a) > 3 * s:
    level = "P1"
elif cur < a * 0.8:
    level = "P2"
else:
    level = None

if level:
    send(level, "GMV 异常: " + str(cur))
`]]],
  ["da-report-weekly","周报自动生成",["周报生成","每周汇总报告","周报模板","周报自动化"],["每周五自动出周报","把一周数据汇总成报告","周报里放什么"],["周报要给结论，不是罗列数字。","固定结构降低阅读成本。"],"用模板固定结构（本周结论、核心指标、异动、下周计划），脚本自动填入指标和环比，异动部分由归因结果自动生成；人工只需补充判断和计划，最后推送到群或邮件。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/weekly_report.py","写入 24 行"]],[["scripts/weekly_report.py","python",`import pandas as pd

start, end = "2025-06-02", "2025-06-08"
kpi = pd.read_sql("""
SELECT SUM(amount) gmv, COUNT(DISTINCT order_id) orders
FROM orders WHERE dt BETWEEN %s AND %s
""", db, params=[start, end])

lines = [
    "# 本周经营周报",
    "",
    "- GMV: " + str(round(kpi["gmv"][0] / 10000, 1)) + " 万",
    "- 订单: " + str(kpi["orders"][0]) + " 单",
    "- 待补充：异动原因与下周计划",
]
open("out/weekly.md", "w", encoding="utf-8").write("\\n".join(lines))
print("done")
`]]],
  ["da-report-permission","报表权限设计",["报表权限","数据权限控制","行级权限","字段脱敏授权"],["不同人只能看自己的数据","敏感字段怎么控制","给业务开报表权限"],["先分角色再配权限。","行级权限靠过滤条件实现。"],"按角色划分数据范围：总部看全部、区域只看本区、门店只看本店，实现上是在查询时自动追加区域过滤条件；敏感字段按角色脱敏或隐藏。权限变更走审批并留审计日志。",[[["先分角色再配权限。","行级权限靠过滤条件实现。"],"按角色划分数据范围：总部看全部、区域只看本区、门店只看本店，实现上是在查询时自动追加区域过滤条件；敏感字段按角色脱敏或隐藏。权限变更走审批并留审计日志。"],[["业务嫌麻烦想要所有数据。"],"提供按需申请流程，说明数据最小化原则；对确有需要的岗位开白名单并定期复核，既满足业务也守住底线。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","server/report_auth.py","写入 20 行"]],[["server/report_auth.py","python",`def scope_filter(sql, user):
    if user.role == "admin":
        return sql
    if user.role == "region":
        return sql + " AND region = " + quote(user.region)
    if user.role == "store":
        return sql + " AND store_id = " + quote(user.store_id)
    raise PermissionError("未知角色")

def render(user, sql):
    safe = scope_filter(sql, user)
    rows = query(safe)
    return mask_sensitive(rows, user.role)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
`]]],
  ["da-report-reuse","报表复用与沉淀",["报表沉淀","公共指标层","避免重复造表","数据集建设"],["每个人都在重复取数","想把常用口径沉淀下来","减少临时表"],["复用从统一指标开始。","公共层要有 owner。"],"把高频取数需求沉淀为公共数据集或宽表，统一定义和加工逻辑，下游只做展示层加工；建立准入机制，新增数据集必须有明确的业务场景和负责人，否则只做临时视图。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/dataset_plan.md","写入 12 行"]],[["docs/dataset_plan.md","markdown",`# 数据集沉淀流程

1. 收集高频取数需求。
2. 判断能否归入现有主题域。
3. 定义粒度、维度、指标。
4. 明确 owner 与服务等级。
5. 上线并登记到数据地图。

原则：
先复用，再新建；
无场景不建表。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
`]]],
  ["da-report-annotation","报表口径附注",["报表说明","口径附注","指标备注","报表使用指南"],["报表里要写清楚口径","别人看不懂我的表","给报表加说明"],["附注要放在看得见的地方。","别指望别人来问。"],"在报表顶部或侧边固定一块说明区，写清统计周期、数据更新时间、核心指标口径和已知限制；复杂口径用脚注编号关联。说明随口径变更同步更新，否则附注比没有更糟。",[[["附注要放在看得见的地方。","别指望别人来问。"],"在报表顶部或侧边固定一块说明区，写清统计周期、数据更新时间、核心指标口径和已知限制；复杂口径用脚注编号关联。说明随口径变更同步更新，否则附注比没有更糟。"],[["说明太长没人看。"],"顶部只放一句话版本的核心口径，完整说明折叠或用问号气泡展开；把「这个数字是什么」讲清楚比堆术语重要。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/annotation.md","写入 12 行"]],[["docs/annotation.md","markdown",`# 报表说明

统计周期：自然日
更新时间：每日 08:30
数据范围：仅含已支付订单

指标说明：
[1] GMV：含运费，不含退款。
[2] 活跃用户：当日有会话的账号数。

限制：
跨端数据以账号口径为准，可能与客户端统计不同。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
`]]],
  ["da-report-pdf-export","报表导出 PDF",["导出 pdf 报表","打印成 pdf","报表排版导出","分页导出"],["报表要发 pdf 给别人","怎么把 excel 排好版导出","pdf 分页乱掉"],["先在 excel 里设好打印区域。","pdf 只是呈现，口径不变。"],"在 Excel 里设好打印区域、纸张方向和缩放比例，再用「另存为 PDF」或脚本调用 LibreOffice 批量导出；长表要设顶端标题行，避免第二页没有表头。固定模板后可用命令行批量生成。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Bash","soffice --headless --convert-to pdf","批量导出 pdf"]],[["scripts/export_pdf.sh","bash",`#!/bin/bash
set -e
for f in out/*.xlsx; do
  soffice --headless --convert-to pdf --outdir out/pdf "$f"
done
ls -l out/pdf
# 运行前先确认输入文件存在
# 输出目录不存在时自动创建
# 日志统一写入 logs 目录，便于排查
# 定时任务请配合调度平台使用
# 失败时返回非零退出码，触发告警
# 幂等设计：重复执行不会产生脏数据
# 敏感信息从环境变量读取，不要写死
# 大批量任务建议分批执行并限流
# 执行时长预期 5 分钟以内
`]]],
  ["da-report-multi-sheet","一个工作簿多子表",["一个工作簿多个 sheet","批量生成子表","分部门 sheet","多表汇总到一个文件"],["每个部门一张 sheet","按地区拆分到不同页签","汇总和明细放一个文件"],["sheet 命名规范统一。","用循环生成，避免手搓。"],"按维度循环创建 sheet，每个 sheet 写入对应数据；命名用「部门_月份」这类可读格式，控制在 50 个以内，太多就改为一个明细 sheet 加筛选。表头样式用模板统一。",[[["sheet 命名规范统一。","用循环生成，避免手搓。"],"按维度循环创建 sheet，每个 sheet 写入对应数据；命名用「部门_月份」这类可读格式，控制在 50 个以内，太多就改为一个明细 sheet 加筛选。表头样式用模板统一。"],[["sheet 之间要互相引用公式。"],"公式里 sheet 名要用引号包起来，例如 销售一部 这种带名字的表需写成带引号的形式；名字里有空格或特殊字符时必须加引号，改动 sheet 名会让公式失效。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/multi_sheet.py","写入 20 行"]],[["scripts/multi_sheet.py","python",`from openpyxl import Workbook
import pandas as pd

wb = Workbook()
wb.remove(wb.active)
df = pd.read_sql("SELECT * FROM sales_detail", db)

for dept, part in df.groupby("dept"):
    ws = wb.create_sheet(dept[:28])
    ws.append(list(part.columns))
    for row in part.itertuples(index=False):
        ws.append(list(row))

wb.save("out/分部门报表.xlsx")
print("sheets:", len(wb.sheetnames))
`]]],
  ["da-report-inline-chart","报表内嵌图表",["报表里插图表","excel 图表联动","动态图表","条件格式迷你图"],["excel 里加趋势图","让图表跟着数据更新","不加图表只加迷你线"],["图表范围用表格对象更稳。","迷你图适合空间有限处。"],"把数据转成「表格对象」再插入图表，新增行会自动纳入；空间紧张时用条件格式里的迷你图（sparkline）展示趋势。图表只保留必要系列，坐标轴从 0 开始以免误导。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/add_chart.py","写入 16 行"]],[["scripts/add_chart.py","python",`from openpyxl import load_workbook
from openpyxl.chart import LineChart, Reference

wb = load_workbook("out/月度报表.xlsx")
ws = wb["汇总"]
chart = LineChart()
chart.title = "月度销售额"
data = Reference(ws, min_col=2, min_row=1, max_row=13)
cats = Reference(ws, min_col=1, min_row=2, max_row=13)
chart.add_data(data, titles_from_data=True)
chart.set_categories(cats)
ws.add_chart(chart, "E2")
wb.save("out/月度报表_图表.xlsx")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
`]]],
  ["da-report-migrate","报表迁移换工具",["报表迁移","旧系统搬数据","换 bi 工具","历史数据搬迁"],["要换 BI 了怎么迁","老报表搬到新平台","迁移后数字对不上"],["先迁口径再迁页面。","并行跑一段再切流量。"],"先盘点旧报表清单和口径，把每个指标的逻辑写成文档；在新平台重建后并行运行两周，逐指标对数，确认一致再下线旧报表。历史数据按需回填，不必全量迁移。",[[["先迁口径再迁页面。","并行跑一段再切流量。"],"先盘点旧报表清单和口径，把每个指标的逻辑写成文档；在新平台重建后并行运行两周，逐指标对数，确认一致再下线旧报表。历史数据按需回填，不必全量迁移。"],[["旧报表没人说得清口径。"],"用旧报表的 SQL 反向还原口径，找原作者确认；实在无法确认的标为「待验证」，迁移后先看一个月再定去留。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/migrate_plan.md","写入 14 行"]],[["docs/migrate_plan.md","markdown",`# 报表迁移步骤

1. 盘点报表与使用情况。
2. 反推并书面化口径。
3. 新平台重建。
4. 双轨运行并对数。
5. 切换并观察一个月。

验收：
核心指标差异率 < 0.1%。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
> 注意：运行前确认权限与依赖已就绪。
`]]],
  ["da-report-performance","报表提速与预计算",["报表打开很慢","预计算","物化视图","加速取数"],["看板加载要十几秒","同样的查询每次都跑","怎么缓存报表数据"],["先定位慢在哪一层。","预计算要权衡新鲜度。"],"用 EXPLAIN 或慢查询日志定位耗时步骤，常见手段是加索引、预聚合出日报表、把结果落到物化视图或缓存。缓存要设过期时间，并在报表上标注数据更新时间。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/materialized.sql","写入 14 行"]],[["sql/materialized.sql","sql",`-- PostgreSQL 物化视图
CREATE MATERIALIZED VIEW mv_daily_gmv AS
SELECT dt, channel, SUM(amount) AS gmv, COUNT(*) AS orders
FROM orders
GROUP BY dt, channel;

CREATE INDEX idx_mv_daily ON mv_daily_gmv(dt);

-- 每日刷新
REFRESH MATERIALIZED VIEW mv_daily_gmv;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
`]]],
  ["da-report-incremental","增量更新报表",["增量更新","只算新增数据","避免全量重跑","水位线"],["数据量太大每次全跑太慢","只处理昨天的新数据","怎么记住算到哪了"],["用水位线记录处理进度。","要保证能补数。"],"记录每张表的水位线（最后处理的日期或 ID），每次只处理水位线之后的数据；重跑时支持指定区间覆盖。增量逻辑要保证幂等，重复执行不会造成重复累计。",[[["用水位线记录处理进度。","要保证能补数。"],"记录每张表的水位线（最后处理的日期或 ID），每次只处理水位线之后的数据；重跑时支持指定区间覆盖。增量逻辑要保证幂等，重复执行不会造成重复累计。"],[["源头会补历史数据怎么办。"],"给关键表加延迟窗口，比如重算最近 3 天；或监听变更日志触发局部重算，避免历史口径被悄悄改写。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/incremental.py","写入 22 行"]],[["scripts/incremental.py","python",`import json
import pandas as pd

state = json.load(open("state/watermark.json"))
last = state.get("orders", "2025-01-01")

df = pd.read_sql(
    "SELECT * FROM orders WHERE pay_date > %s", db, params=[last]
)
summary = df.groupby("dt")["amount"].sum()

for dt, value in summary.items():
    upsert("dws_daily_gmv", dt, float(value))

state["orders"] = str(df["pay_date"].max())
json.dump(state, open("state/watermark.json", "w"))
print("updated to", state["orders"])
`]]],
  ["da-report-test","报表测试与比对",["报表测试","数据比对测试","上线前验证","回归测试报表"],["怎么确认报表改对了","新旧口径对比","上线前要测什么"],["先准备预期结果。","边界日期最容易错。"],"为关键报表准备一组固定日期的预期结果，改动后自动跑新旧两版并逐格比对；重点覆盖月初月末、跨年、空数据、权限边界。差异超阈值的用例必须人工确认后再发布。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","tests/test_report.py","写入 22 行"]],[["tests/test_report.py","python",`import pandas as pd

old = pd.read_excel("snapshots/expected.xlsx")
new = pd.read_excel("out/current.xlsx")

assert list(old.columns) == list(new.columns), "列结构不一致"
assert len(old) == len(new), "行数不一致"

diff = (old.select_dtypes("number") - new.select_dtypes("number")).abs()
bad = diff[diff > 0.01].dropna(how="all")
print("差异单元格:", bad.size)
assert bad.empty, bad.head()
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
`]]],
  ["da-report-sla","数据产出时效保障",["数据几点前出","产出时间保障","延迟监控","sla 约定"],["报表总在上班后很久才出","怎么保证八点前出数","数据延迟谁负责"],["先定义每个表的产出时间。","超时要有升级机制。"],"和下游约定每张核心表的产出 SLA，并在调度里设置超时告警；连续延迟要复盘是上游依赖、资源不足还是任务本身慢。SLA 达成率纳入数据团队的例行汇报。",[[["先定义每个表的产出时间。","超时要有升级机制。"],"和下游约定每张核心表的产出 SLA，并在调度里设置超时告警；连续延迟要复盘是上游依赖、资源不足还是任务本身慢。SLA 达成率纳入数据团队的例行汇报。"],[["上游总是不稳定。"],"把上游关键表纳入同一个调度链路并设置优先级，核心链路的资源单独保障；同时准备降级方案，延迟时先发部分结论并标注。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/sla.md","写入 12 行"]],[["docs/sla.md","markdown",`# 产出 SLA

核心表：
- dwd_order_detail 07:00 前
- dws_daily_gmv 07:30 前
- ads_board 08:00 前

告警：
超时 15 分钟提醒负责人
超时 30 分钟升级组长

降级：
先发昨日缓存版本并标注。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
`]]],
  ["da-report-metadata","元数据管理",["元数据","数据地图","字段说明","表管理"],["想知道表里有哪些字段","数据资产怎么管","字段没人维护说明"],["元数据要有人维护才有用。","从最核心的表做起。"],"给核心表登记字段说明、负责人、更新频率和数据血缘，落在数据地图或元数据平台里；字段注释直接从数据库 comment 同步，减少手工维护。新表上线必须填写元数据才算完成。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/sync_meta.py","写入 20 行"]],[["scripts/sync_meta.py","python",`import pandas as pd

tables = query("""
SELECT table_name, column_name, comment
FROM meta_columns
WHERE update_time > CURRENT_DATE - 30
""")
for row in tables.itertuples(index=False):
    upsert_meta(row.table_name, row.column_name, row.comment)

missing = query("SELECT table_name FROM tables WHERE owner IS NULL")
print("缺负责人的表:", len(missing))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
`]]],
  ["da-report-mart","数据集市建设",["数据集市","主题域划分","宽表层","指标服务"],["想建数据集市","主题怎么划","宽表和数据集区别"],["按业务过程划分主题。","先服务场景再谈完美。"],"数据集市按业务过程（交易、用户、商品、履约）组织，每个主题下做轻度汇总的宽表和指标视图，直接服务分析和报表；先选两个高频场景落地，跑通后再扩展，别一开始追求全覆盖。",[[["按业务过程划分主题。","先服务场景再谈完美。"],"数据集市按业务过程（交易、用户、商品、履约）组织，每个主题下做轻度汇总的宽表和指标视图，直接服务分析和报表；先选两个高频场景落地，跑通后再扩展，别一开始追求全覆盖。"],[["和业务方理解不一致。"],"每个主题先出一页数据地图，标明核心表、粒度、负责人和主要口径，让业务方在同一个视野里提意见，避免闭门造车。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/mart_plan.md","写入 14 行"]],[["docs/mart_plan.md","markdown",`# 数据集市规划

主题域：
- 交易：订单、支付、退款
- 用户：账户、行为、分层
- 商品：SKU、价格、库存
- 履约：物流、售后

交付形式：
DWS 宽表 + 指标视图 + 数据服务

节奏：
先两个场景，再逐步扩展。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
`]]],
  ["da-report-api","指标接口化",["指标 api","数据服务化","接口返回指标","指标中台接口"],["想把指标做成接口","给业务系统供数","指标不要在报表里硬编码"],["接口要语义清晰、可缓存。","口径变更要考虑兼容。"],"把核心指标封装成查询接口，入参是维度和时间范围，出参带口径说明和单位；接口层做缓存和限流。口径变更时用版本号区分，避免下游悄悄变数。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","server/metric_api.py","写入 22 行"]],[["server/metric_api.py","python",`from flask import Flask, request, jsonify

app = Flask(__name__)

@app.route("/api/v1/gmv")
def gmv():
    start = request.args["start"]
    end = request.args["end"]
    channel = request.args.get("channel")
    value = query_gmv(start, end, channel)
    return jsonify({
        "metric": "gmv",
        "unit": "元",
        "value": value,
        "window": [start, end],
    })
`]]],
  ["da-report-online-sheet","在线表格联动",["在线表格","多人编辑报表","表格同步数据","飞书表格自动更新"],["多人一起维护一张表","在线表格自动拉数","减少互传文件"],["先定编辑规则，不然会乱。","敏感数据谨慎上云。"],"用在线表格承载需要协作的部分，通过 API 定时把数据库结果写入数据区，把编辑区隔离出来防止公式被覆盖；设置权限和修订记录，重要版本另存快照。",[[["先定编辑规则，不然会乱。","敏感数据谨慎上云。"],"用在线表格承载需要协作的部分，通过 API 定时把数据库结果写入数据区，把编辑区隔离出来防止公式被覆盖；设置权限和修订记录，重要版本另存快照。"],[["担心数据安全。"],"敏感字段脱敏后再同步，或用企业级在线表格并配置私有部署；同时限定编辑权限，数据区只允许脚本写入。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/sync_sheet.py","写入 20 行"]],[["scripts/sync_sheet.py","python",`import requests
import pandas as pd

df = pd.read_sql("SELECT * FROM daily_kpi", db)
rows = df.astype(str).values.tolist()
url = "https://open.feishu.cn/open-apis/sheets/v2/spreadsheets/XXX/values"
body = {"valueRange": {"range": "Sheet1!A1:F20", "values": rows}}
requests.put(url, json=body, headers={"Authorization": "Bearer " + token})
print("synced", len(rows))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-excel-array-formula","数组公式",["数组公式","多单元格同时算","动态数组","spill 溢出"],["想一个公式填充一整片区域","动态数组怎么用","公式结果溢出报错"],["老版本需要三键输入。","动态数组是版本特性。"],"传统数组公式用 Ctrl+Shift+Enter 输入，花括号自动生成；Excel 365 支持动态数组，公式结果会自动溢出到相邻区域，溢出区被占用时会报 SPILL 错误，清掉阻挡内容即可。",[[["老版本需要三键输入。","动态数组是版本特性。"],"传统数组公式用 Ctrl+Shift+Enter 输入，花括号自动生成；Excel 365 支持动态数组，公式结果会自动溢出到相邻区域，溢出区被占用时会报 SPILL 错误，清掉阻挡内容即可。"],[["对方还在用旧版本。"],"让旧版本用户改用普通公式逐行下拉，或用 SUMPRODUCT、AGGREGATE 这类天生数组化的函数绕过数组公式，兼容性最好。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/array_formula.md","写入 14 行"]],[["docs/array_formula.md","markdown",`# 数组公式

旧版输入：Ctrl + Shift + Enter
自动带花括号 {=...}

示例（求 A 列大于 0 的和）：
=SUM(IF(A1:A10>0, A1:A10))

365 动态数组：
=FILTER(A1:B10, B1:B10>100)
=UNIQUE(A1:A10)
=SORT(A1:A10)

SPILL 错误：
溢出区域被占用，清空即可。
`]]],
  ["da-excel-named-range","定义名称与动态区域",["名称管理器","定义名称","动态区域","offset 名称"],["想给区域起个名字","数据增加后公式自动扩展","下拉菜单引用动态范围"],["名称可以简化公式。","OFFSET 是易失函数，量大慎用。"],"在公式选项卡里定义名称指向固定区域或 OFFSET 动态区域，之后公式里直接用名字；COUNTA 配合 OFFSET 能让数据范围随新增行自动扩展，但它是易失性函数，数据量大会拖慢表格。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/named_range.md","写入 12 行"]],[["docs/named_range.md","markdown",`# 定义名称

静态区域：
Data = Sheet1!$A$2:$A$100

动态区域：
=OFFSET(Sheet1!$A$2, 0, 0, COUNTA(Sheet1!$A:$A)-1, 1)

用法：
=SUM(Data)

注意：
OFFSET 属于易失函数，
数据量大时优先用表格对象。
> 备注：以上口径需与数据团队确认后固化。
`]]],
  ["da-excel-sumproduct","SUMPRODUCT 技巧",["sumproduct","乘积求和","乘积条件统计","条件乘加"],["加权求和怎么算","同时满足两条件的计数","不用辅助列做条件汇总"],["SUMPRODUCT 天生数组化。","各数组长度必须一致。"],"SUMPRODUCT(A 列， B 列） 得到对应乘积之和，做条件汇总就写成 SUMPRODUCT((条件1)*(条件2)*数值列）；比 COUNTIFS 更灵活，能一次算出加权和、条件均值等。",[[["SUMPRODUCT 天生数组化。","各数组长度必须一致。"],"SUMPRODUCT(A 列， B 列） 得到对应乘积之和，做条件汇总就写成 SUMPRODUCT((条件1)*(条件2)*数值列）；比 COUNTIFS 更灵活，能一次算出加权和、条件均值等。"],[["条件里涉及 OR 逻辑。"],"把乘法换成加法：条件1 + 条件2 > 0 表示满足其一；记得外层再套一层判断避免重复计数，必要时除以权重。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/sumproduct.xlsx","写入 8 行公式"]],[["excel/sumproduct.xlsx","excel",`乘积求和：
=SUMPRODUCT(B2:B10, C2:C10)

多条件求和：
=SUMPRODUCT((A2:A10="华东")*(B2:B10="A 级")*C2:C10)

多条件计数：
=SUMPRODUCT((A2:A10="华东")*(B2:A10="A 级")*1)

条件均值：
=SUMPRODUCT(...)/SUMPRODUCT(条件*1)
说明：公式以 Excel 365 为例，低版本可能需数组公式。
把公式填入首行后向下拖拽填充。
注意检查单元格格式，避免文本型数字参与计算。
命名区域建议在名称管理器中统一维护。
`]]],
  ["da-excel-text-funcs","文本函数组合",["left right mid","提取字符串","文本拼接","len 长度"],["取前四位编号","从中间截取一段","把几列拼成一列"],["先确定起点和长度。","MID 的第二参数是起始位。"],"LEFT 取左侧 n 位，RIGHT 取右侧，MID 从指定位置取 n 位；拼接用 & 或 CONCAT/TEXTJOIN。TEXT 函数可以把日期数字套成固定格式，常配合提取结果统一展示。",[[["先确定起点和长度。","MID 的第二参数是起始位。"],"LEFT 取左侧 n 位，RIGHT 取右侧，MID 从指定位置取 n 位；拼接用 & 或 CONCAT/TEXTJOIN。TEXT 函数可以把日期数字套成固定格式，常配合提取结果统一展示。"],[["要按分隔符拆词。"],"没有 TEXTBEFORE/TEXTAFTER 的旧版本，用 FIND 定位分隔符位置，再用 LEFT/RIGHT/MID 组合截取；365 直接用这两个新函数更省事。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/text_funcs.py","写入 16 行"]],[["scripts/text_funcs.py","python",`from openpyxl import load_workbook

wb = load_workbook("data/客户编码.xlsx")
ws = wb.active
for r in range(2, ws.max_row + 1):
    code = str(ws.cell(r, 1).value)
    ws.cell(r, 2).value = "=LEFT(A" + str(r) + ",4)"
    ws.cell(r, 3).value = "=MID(A" + str(r) + ",6,3)"
    ws.cell(r, 4).value = "=RIGHT(A" + str(r) + ",2)"
    ws.cell(r, 5).value = "=LEN(A" + str(r) + ")"
wb.save("data/文本解析.xlsx")
print("rows:", ws.max_row - 1)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
`]]],
  ["da-excel-len-chinese","中英文长度判断",["lenb","字节长度","区分中英文","字符数统计"],["中文占两个字符吗","怎么数实际字符数","统计单元格字符数"],["LEN 数字符，LENB 数字节。","中文一个字符两个字节。"],"LEN 返回字符数，LENB 返回字节数；中文在 LENB 下算 2。用 (LENB-LEN) 可以估算中文个数，或用 EXACT 配合 UNICODE 判断具体字符，避免混合文本的长度统计出错。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/字符统计.xlsx","写入 6 行公式"]],[["excel/字符统计.xlsx","excel",`字符数：
=LEN(A2)

字节数：
=LENB(A2)

中文估计个数：
=LENB(A2)-LEN(A2)

判断是否全英文：
=IF(LENB(A2)=LEN(A2),"英文","含中文")

显示定长（不足补零）：
=RIGHT("00000"&A2,5)
说明：公式以 Excel 365 为例，低版本可能需数组公式。
`]]],
  ["da-excel-extract-email","提取邮箱和链接",["提取邮箱","提取网址","正则提取","从文本找链接"],["一列备注里找出邮箱","提取单元格里的网址","批量抓出账号信息"],["先看格式是否规整。","正则最灵活但版本受限。"],"格式规整时用 FIND(\"@\") 配合 MID 提取邮箱；Excel 365 可用 TEXTSPLIT 或正则函数直接匹配；旧版本只能写复杂公式或借助 Power Query 的正则，量大建议走脚本。",[[["先看格式是否规整。","正则最灵活但版本受限。"],"格式规整时用 FIND(\"@\") 配合 MID 提取邮箱；Excel 365 可用 TEXTSPLIT 或正则函数直接匹配；旧版本只能写复杂公式或借助 Power Query 的正则，量大建议走脚本。"],[["格式五花八门。"],"用 Power Query 的自定义列配合 Text.Select 提取字母数字和符号组合，或者导出后用 Python 正则统一处理，比在单元格里硬写公式稳得多。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/extract_email.py","写入 18 行"]],[["scripts/extract_email.py","python",`import re
import pandas as pd

df = pd.read_excel("data/客户备注.xlsx")
text = df["备注"].astype(str)
pat = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}")

emails = text.map(lambda s: ";".join(pat.findall(s)))
df["邮箱"] = emails
df["网址"] = text.str.extract(r"(https?://[^\\s]+)")[0]
df.to_excel("data/备注_提取.xlsx", index=False)
print(df[["邮箱", "网址"]].head())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
`]]],
  ["da-excel-custom-format","自定义数字格式",["自定义格式","千分位","显示万元","数字格式代码"],["数字显示成万","加上千分位逗号","负数显示红色括号"],["格式只改外观不改值。","分号分隔正负零。"],"右键设置单元格格式，在自定义里写代码：#,##0.00 是千分位两位小数，0!.0,\"万\" 可显示万元，[红色](#,##0) 让负数显示红色括号。格式不影响计算，只是显示层。",[[["格式只改外观不改值。","分号分隔正负零。"],"右键设置单元格格式，在自定义里写代码：#,##0.00 是千分位两位小数，0!.0,\"万\" 可显示万元，[红色](#,##0) 让负数显示红色括号。格式不影响计算，只是显示层。"],[["想要「第 3 名」这种前后缀。"],"格式代码里加文本即可：\"第 \"0\" 名\"，引号内是字面量；单位、币种符号都可以这样挂，不需要改原始数据。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/format_code.md","写入 14 行"]],[["docs/format_code.md","markdown",`# 常用格式代码

千分位两位小数：
#,##0.00

百分比一位：
0.0%

万元显示：
0.0,"万"

带千分位和括号负数：
#,##0;[Red](#,##0)

文本前后缀：
"第 "0" 名"

记住：
分号分隔 正;负;零;文本。
格式不改值，只改显示。
`]]],
  ["da-excel-multi-lookup","多条件查找",["多条件查找","两个条件匹配","复合键查找","index match 多条件"],["按品类和月份查销量","同时匹配两个字段","不用辅助列的双条件查找"],["可以拼唯一键，也可以数组匹配。","INDEX+MATCH 更通用。"],"最简单是加辅助列把两个条件拼接成唯一键再 VLOOKUP；不想加列就用数组公式 INDEX(返回区， MATCH(1,(条件1)*(条件2),0))，365 直接回车，旧版要 Ctrl+Shift+Enter。",[[["可以拼唯一键，也可以数组匹配。","INDEX+MATCH 更通用。"],"最简单是加辅助列把两个条件拼接成唯一键再 VLOOKUP；不想加列就用数组公式 INDEX(返回区， MATCH(1,(条件1)*(条件2),0))，365 直接回车，旧版要 Ctrl+Shift+Enter。"],[["旧版写数组总报错。"],"检查是否按了三键、括号是否配对；或者改用 SUMPRODUCT 定位行号再 INDEX，避开数组公式的三键要求。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/双条件查找.xlsx","写入 8 行公式"]],[["excel/双条件查找.xlsx","excel",`方法一：辅助键
辅助列 = A2&B2
=VLOOKUP(条件1&条件2, 辅助区域, 3, FALSE)

方法二：数组公式
=INDEX(C:C, MATCH(1, (A:A=条件1)*(B:B=条件2), 0))

方法三：SUMPRODUCT 定位
=INDEX(C2:C100, SUMPRODUCT((A2:A100=条件1)*(B2:B100=条件2)*ROW(A2:A100))-1)
说明：公式以 Excel 365 为例，低版本可能需数组公式。
把公式填入首行后向下拖拽填充。
注意检查单元格格式，避免文本型数字参与计算。
命名区域建议在名称管理器中统一维护。
跨表引用使用结构化引用更稳定。
关键报表另存一份数值快照，防止公式误改。
`]]],
  ["da-excel-unique-filter","UNIQUE 与 FILTER",["unique 函数","filter 函数","动态筛选","提取不重复列表"],["提取不重复的部门名单","按条件筛出明细","自动更新的清单"],["动态数组函数会溢出。","条件写法要注意运算符。"],"UNIQUE(区域） 返回去重列表，FILTER(区域， 条件） 按条件筛选；两者可嵌套。条件里等于用单字段比较，或者用乘号表示且、加号表示或，结果自动溢出，源数据变化时自动更新。",[[["动态数组函数会溢出。","条件写法要注意运算符。"],"UNIQUE(区域） 返回去重列表，FILTER(区域， 条件） 按条件筛选；两者可嵌套。条件里等于用单字段比较，或者用乘号表示且、加号表示或，结果自动溢出，源数据变化时自动更新。"],[["版本太老没有这些函数。"],"旧版本用高级筛选功能实现去重，条件筛选用自动筛选或辅助列标记后筛选；大量数据建议直接上 Power Query。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/unique_filter.md","写入 14 行"]],[["docs/unique_filter.md","markdown",`# UNIQUE / FILTER

去重：
=UNIQUE(A2:A100)

多条件筛选：
=FILTER(A2:C100, (B2:B100="华东")*(C2:C100>500))

排除空值：
=FILTER(A2:A100, A2:A100<>"")

从大到小取前 5：
=TAKE(SORT(C2:C100,,-1), 5)

提示：源数据变动结果自动刷新。
`]]],
  ["da-excel-xmatch","XMATCH 精确匹配位置",["xmatch","匹配位置","返回索引","查找第几个"],["想拿到匹配项在第几行","代替 match 函数","双向匹配"],["XMATCH 是 MATCH 增强版。","支持搜索方向和匹配模式。"],"XMATCH(查找值， 查找数组， [匹配模式], [搜索方向]) 返回位置而非值，默认精确匹配，还能从后往前搜；常和 INDEX 组合实现查找，比 MATCH 更直观。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/xmatch.xlsx","写入 6 行公式"]],[["excel/xmatch.xlsx","excel",`基础：
=XMATCH("张三", A2:A100)

取对应值：
=INDEX(B2:B100, XMATCH("张三", A2:A100))

从后往前找：
=XMATCH("张三", A2:A100, 0, -1)

模糊匹配（通配符）：
=XMATCH("*华东*", A2:A100, 2)
说明：公式以 Excel 365 为例，低版本可能需数组公式。
把公式填入首行后向下拖拽填充。
注意检查单元格格式，避免文本型数字参与计算。
命名区域建议在名称管理器中统一维护。
`]]],
  ["da-excel-countifs","COUNTIFS 多条件计数",["countifs","多条件计数","满足任一条件","条件计数"],["统计某月某渠道的单量","满足两个条件之一怎么算","数出达标门店数"],["AND 用乘号或 COUNTIFS。","OR 用加法或两个函数相加。"],"COUNTIFS（区域1，条件1，区域2，条件2） 统计同时满足的记录数；要满足任一条件，用 COUNTIFS(...)+COUNTIFS(...)，注意两个条件有交集时要减去重复部分。",[[["AND 用乘号或 COUNTIFS。","OR 用加法或两个函数相加。"],"COUNTIFS（区域1，条件1，区域2，条件2） 统计同时满足的记录数；要满足任一条件，用 COUNTIFS(...)+COUNTIFS(...)，注意两个条件有交集时要减去重复部分。"],[["条件会互相重叠。"],"用容斥原理：A 或 B 的个数 = A + B - 既 A 又 B，最后一项用 COUNTIFS 同时带两组条件计算。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/countifs.xlsx","写入 8 行公式"]],[["excel/countifs.xlsx","excel",`同时满足：
=COUNTIFS(A:A,"华东", B:B,">100")

任一满足：
=COUNTIFS(A:A,"华东") + COUNTIFS(B:B,">100")
 - COUNTIFS(A:A,"华东", B:B,">100")

区间计数：
=COUNTIFS(C:C,">=60", C:C,"<=90")

带通配：
=COUNTIFS(D:D,"*旗舰店")
说明：公式以 Excel 365 为例，低版本可能需数组公式。
把公式填入首行后向下拖拽填充。
注意检查单元格格式，避免文本型数字参与计算。
`]]],
  ["da-excel-averageifs","AVERAGEIFS 条件均值",["averageifs","条件平均","分组平均值","带条件均值"],["算某渠道的客单价","某部门的平均分","排除异常后的均值"],["分母是满足条件的记录数。","没有满足项会报错。"],"AVERAGEIFS（均值列， 条件列1， 条件1, ...) 计算满足全部条件的平均值；没有匹配项时返回 DIV/0，用 IFERROR 兜底。条件里可用通配符和比较符。",[[["分母是满足条件的记录数。","没有满足项会报错。"],"AVERAGEIFS（均值列， 条件列1， 条件1, ...) 计算满足全部条件的平均值；没有匹配项时返回 DIV/0，用 IFERROR 兜底。条件里可用通配符和比较符。"],[["想排除极值再平均。"],"先用条件过滤掉异常区间（如金额 < 均值+3σ），再对剩余数据求均值；或改用中位数，天然抗极值。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/averageifs.xlsx","写入 6 行公式"]],[["excel/averageifs.xlsx","excel",`分组平均：
=AVERAGEIFS(C:C, A:A,"市场部", B:B,"在职")

客单价：
=AVERAGEIFS(D:D, A:A,"线上")

带兜底：
=IFERROR(AVERAGEIFS(C:C,A:A,"华东"), 0)

排除极值：
=AVERAGEIFS(C:C, C:C, "<"&AVERAGE(C:C)*3)
说明：公式以 Excel 365 为例，低版本可能需数组公式。
把公式填入首行后向下拖拽填充。
注意检查单元格格式，避免文本型数字参与计算。
命名区域建议在名称管理器中统一维护。
`]]],
  ["da-excel-indirect","INDIRECT 动态引用",["indirect","跨表引用","动态表名","拼接引用"],["表名会变要怎么引用","根据单元格切换数据源","跨 sheet 取值"],["INDIRECT 是文本转引用。","引用文本拼接容易错引号。"],"INDIRECT(\"Sheet1!A1\") 把文本变成引用；表名放在单元格里时用 INDIRECT(B1&\"!A1\") 实现动态切换。注意它无法感知关闭的工作簿，跨文件引用会失败，且是易失函数。",[[["INDIRECT 是文本转引用。","引用文本拼接容易错引号。"],"INDIRECT(\"Sheet1!A1\") 把文本变成引用；表名放在单元格里时用 INDIRECT(B1&\"!A1\") 实现动态切换。注意它无法感知关闭的工作簿，跨文件引用会失败，且是易失函数。"],[["总是报 #REF!。"],"八成是文本拼接少了感叹号或引号，打印出 INDIRECT 的入参检查；表名含空格时必须整体加单引号。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/indirect.xlsx","写入 6 行公式"]],[["excel/indirect.xlsx","excel",`固定引用：
=INDIRECT("Sheet2!B5")

动态表名（A1 放表名）：
=INDIRECT(A1&"!B5")

含空格表名：
=INDIRECT("'"&A1&"'!B5")

动态区域：
=SUM(INDIRECT("data!"&B1))
说明：公式以 Excel 365 为例，低版本可能需数组公式。
把公式填入首行后向下拖拽填充。
注意检查单元格格式，避免文本型数字参与计算。
命名区域建议在名称管理器中统一维护。
`]]],
  ["da-excel-color-sum","按颜色或筛选汇总",["按颜色汇总","颜色标记统计","单元格颜色求和","筛选后求和 subtotal"],["标红的格子单独求和","筛选后只要可见格的合计","隐藏行不计入总数"],["SUBTOTAL 忽略隐藏行。","按颜色需借助宏表函数。"],"筛选后的合计用 SUBTOTAL(109, 区域），第二参数 109 表示求和且忽略手动隐藏行；按单元格颜色统计在新版可用宏表函数 GET.CELL，或用 VBA 自定义函数。",[[["SUBTOTAL 忽略隐藏行。","按颜色需借助宏表函数。"],"筛选后的合计用 SUBTOTAL(109, 区域），第二参数 109 表示求和且忽略手动隐藏行；按单元格颜色统计在新版可用宏表函数 GET.CELL，或用 VBA 自定义函数。"],[["对方只想算当前筛选结果。"],"SUBTOTAL 会自动跟随筛选状态变化，正合需求；注意它默认忽略手动隐藏行但不一定忽略筛选隐藏行，选对功能号（9 或 109）很重要。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/subtotal.xlsx","写入 6 行公式"]],[["excel/subtotal.xlsx","excel",`筛选后求和：
=SUBTOTAL(109, B2:B100)

筛选后计数：
=SUBTOTAL(103, B2:B100)

包含手动隐藏：
=SUBTOTAL(9, B2:B100)

分类汇总：
数据 - 分类汇总 - 按部门求和
说明：公式以 Excel 365 为例，低版本可能需数组公式。
把公式填入首行后向下拖拽填充。
注意检查单元格格式，避免文本型数字参与计算。
命名区域建议在名称管理器中统一维护。
`]]],
  ["da-excel-subtotal","分类汇总与分级显示",["subtotal","分类汇总","筛选后合计","分级显示"],["按部门小计再总计","折叠展开明细","表格分层显示"],["分类汇总前要先排序。","小计函数用 SUBTOTAL。"],"先按分组列排序，再用「数据 - 分类汇总」选分组字段和汇总方式，生成小计行与分级显示条；左侧按钮可折叠明细。替换现有汇总时勾选「替换当前分类汇总」。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/subtotal.md","写入 12 行"]],[["docs/subtotal.md","markdown",`# 分类汇总步骤

1. 按分组列排序。
2. 数据 - 分类汇总。
3. 分类字段选分组列。
4. 汇总方式选求和/计数。
5. 勾选替换当前分类汇总。

左侧 1/2/3 控制显示层级。
再次进入可删除分类汇总。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
> 注意：运行前确认权限与依赖已就绪。
`]]],
  ["da-excel-wildcard-replace","通配符模糊替换",["通配符","模糊替换","问号星号","按模式替换"],["所有带括号的都删掉","把类似编号统一改掉","按前缀批量改名"],["星号代表任意多字符。","问号代表单个字符。"],"Ctrl+H 里勾选「使用通配符」，用 * 匹配任意长度、? 匹配单个字符；替换框留空即为删除匹配内容。确切的星号或问号前面加 ~ 转义。",[[["星号代表任意多字符。","问号代表单个字符。"],"Ctrl+H 里勾选「使用通配符」，用 * 匹配任意长度、? 匹配单个字符；替换框留空即为删除匹配内容。确切的星号或问号前面加 ~ 转义。"],[["要替换的内容本身含星号。"],"在星号前加波浪号 ~* 表示字面星号；通配符只在查找替换和 COUNTIF/SUMIF 系列里生效，普通公式比较不受影响。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/wildcard.md","写入 12 行"]],[["docs/wildcard.md","markdown",`# 通配符规则

* 任意多个字符
? 任意一个字符
~ 转义符

示例：
查找 "华东*" → 所有华东开头
查找 "2025-??-01" → 每月 1 日
查找 "~*" → 字面星号

适用：
查找替换、COUNTIF、SUMIF、
VLOOKUP 模糊匹配。
> 备注：以上口径需与数据团队确认后固化。
`]]],
  ["da-excel-currency-case","金额转大写",["金额大写","人民币大写","数字转中文","支票大写"],["合同里要填大写金额","把 1234.5 转成大写","自动生成大写栏"],["用 TEXT 配合数组格式。","角分为零要补整字。"],"用固定公式把数字按位转中文并拼上元角分，核心是 TEXT（数字，\"[DBNum2]0.00\") 再逐个替换数字为汉字；网上有成熟模板可直接套用，注意小数部分和零的补位。",[[["用 TEXT 配合数组格式。","角分为零要补整字。"],"用固定公式把数字按位转中文并拼上元角分，核心是 TEXT（数字，\"[DBNum2]0.00\") 再逐个替换数字为汉字；网上有成熟模板可直接套用，注意小数部分和零的补位。"],[["涉及财务合同。"],"正式合同建议以财务系统输出为准，表格公式仅作辅助；上线前拿几组含零、含角的边界样例逐个核对。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/rmb_upper.md","写入 16 行"]],[["docs/rmb_upper.md","markdown",`# 金额大写模板（简版）

核心思路：
1. TEXT(A2,"[DBNum2]0.00") 转中文数位
2. 替换阿拉伯数字为汉字
3. 补「元」「角」「分」「整」

边界检查：
- 0.01 → 壹分
- 10.00 → 壹拾元整
- 100.50 → 壹佰元伍角

财务用途请以专业系统为准。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
`]]],
  ["da-excel-age-calc","精确计算年龄工龄",["算年龄","工龄计算","满几岁","入职周年"],["按周岁算年龄","算员工工龄到年月","合同到期日提醒"],["DATEDIF 隐藏函数但好用。","虚岁和周岁别混。"],"周岁用 DATEDIF（生日， TODAY(), \"Y\")，工龄同理；要显示「X 年 Y 个月」就分别取 Y 和 YM 再拼接。合同到期可用 EDATE 加月份，配合条件格式提前提醒。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/年龄工龄.xlsx","写入 8 行公式"]],[["excel/年龄工龄.xlsx","excel",`周岁：
=DATEDIF(B2,TODAY(),"Y")

带月份：
=DATEDIF(B2,TODAY(),"Y")&" 年 "&DATEDIF(B2,TODAY(),"YM")&" 个月"

入职周年：
=EDATE(C2,12*DATEDIF(C2,TODAY(),"Y"))

到期提醒：
=IF(DATEDIF(TODAY(),D2,"D")<30,"即将到期","")
说明：公式以 Excel 365 为例，低版本可能需数组公式。
把公式填入首行后向下拖拽填充。
注意检查单元格格式，避免文本型数字参与计算。
命名区域建议在名称管理器中统一维护。
`]]],
  ["da-excel-overtime","工时加班统计",["加班时长统计","考勤工时","迟到早退","调休余额"],["算每人本月加班小时","迟到次数统计","调休还剩多少"],["时长统一存成小时小数。","跨天班次要特殊处理。"],"打卡时间相减得到时长，乘 24 转小时；加班按工作日晚间和周末分别计，调休余额用累计加班减已休。跨零点班次先把结束时间加一天再算，避免负数。",[[["时长统一存成小时小数。","跨天班次要特殊处理。"],"打卡时间相减得到时长，乘 24 转小时；加班按工作日晚间和周末分别计，调休余额用累计加班减已休。跨零点班次先把结束时间加一天再算，避免负数。"],[["考勤机导出的格式乱。"],"先在 Power Query 里统一时间格式并清洗异常打卡（缺卡、重复打卡），再计算；否则公式会算出一堆负数。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/overtime.py","写入 20 行"]],[["scripts/overtime.py","python",`import pandas as pd

df = pd.read_excel("data/考勤.xlsx")
df["上班"] = pd.to_datetime(df["上班"])
df["下班"] = pd.to_datetime(df["下班"])
df.loc[df["下班"] < df["上班"], "下班"] += pd.Timedelta(days=1)
df["工时"] = (df["下班"] - df["上班"]).dt.total_seconds() / 3600
df["平时加班"] = (df["工时"] - 8).clip(lower=0)
late = df[df["上班"].dt.hour >= 9]
print("本月迟到人次:", len(late))
print(df.groupby("姓名")["平时加班"].sum())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-excel-attendance","排班与出勤统计",["排班表","考勤统计","轮班","出勤天数"],["做一张排班表","统计出勤天数","夜班怎么排"],["排班是约束问题，出勤是统计问题。","先建班次字典。"],"建立班次字典表（班次名、开始、结束、时长），排班表用 VLOOKUP 关联；出勤统计按人按月汇总出勤天数和工时，缺卡标记出来交人工核对，别直接当缺勤扣钱。",null,1,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/roster.py","写入 18 行"]],[["scripts/roster.py","python",`import pandas as pd

df = pd.read_excel("data/排班.xlsx")
days = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]
df["出勤天数"] = df[days].apply(
    lambda r: sum(v not in ("休", "", None) for v in r), axis=1
)
summary = df.groupby("部门")["出勤天数"].mean()
print(summary)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-excel-budget-actual","预算执行对比",["预算执行","实际与预算差异","预算完成率","差异分析表"],["看各科目预算用了多少","完成率怎么算","超支项目标红"],["完成率和使用率是两个口径。","差异要拆价格量和价差。"],"预算执行表并排放预算、实际、差异和完成率；完成率 = 实际/预算，但费用类看使用率更合适，收入类才看完成率。差异分析进一步拆成量差与价差，帮助定位责任。",[[["完成率和使用率是两个口径。","差异要拆价格量和价差。"],"预算执行表并排放预算、实际、差异和完成率；完成率 = 实际/预算，但费用类看使用率更合适，收入类才看完成率。差异分析进一步拆成量差与价差，帮助定位责任。"],[["预算中途调整过。"],"保留预算版本，按生效日期对齐实际发生额；对比时用同一版本预算，并在表头注明版本号。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/预算执行.xlsx","写入 8 行公式"]],[["excel/预算执行.xlsx","excel",`假设 B 列预算、C 列实际：

差异：
=C2-B2

差异率：
=(C2-B2)/B2

费用使用率：
=C2/B2

条件格式：
超支 10% 标红，低于 80% 标黄

说明：收入看完成率，费用看使用率。
`]]],
  ["da-excel-invoice","发票台账管理",["发票台账","进项销项统计","发票核验","开票记录"],["登记开票信息并查重","统计进项销项","发票号重复检测"],["发票号是唯一键。","状态要能追踪。"],"台账字段包含发票代码、号码、日期、金额、税额、对方单位、状态；用 COUNTIF 查重，SUMIF 按税率统计销项；已认证未认证分开标记，定期和税务系统导出的清单对账。",[[["发票号是唯一键。","状态要能追踪。"],"台账字段包含发票代码、号码、日期、金额、税额、对方单位、状态；用 COUNTIF 查重，SUMIF 按税率统计销项；已认证未认证分开标记，定期和税务系统导出的清单对账。"],[["发票号是文本型数字。"],"统一转文本并补零到固定长度，否则前导零丢失会造成查重失效；导入时就要设定列格式为文本。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/invoice.py","写入 18 行"]],[["scripts/invoice.py","python",`import pandas as pd

df = pd.read_excel("data/发票台账.xlsx", dtype={"发票号": str})
dup = df[df.duplicated("发票号", keep=False)]
print("重复发票:", len(dup))

sales = df[df["类型"] == "销项"].groupby("税率")["金额"].sum()
buy = df[df["类型"] == "进项"].groupby("税率")["金额"].sum()
print("销项:", sales.to_dict())
print("进项:", buy.to_dict())
print("待认证:", (df["状态"] != "已认证").sum())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-excel-gantt","项目甘特图",["甘特图","项目排期","甘特进度条","排期时间轴"],["做一个项目进度图","任务排期可视化","看谁的任务延期"],["用堆积条形图模拟甘特。","日期轴刻度要连续。"],"用堆积条形图：第一段透明作为偏移，第二段彩色表示工期；横轴设为日期刻度，纵轴是任务名，再加一列今日线辅助查看进度。任务多时按负责人分组配色。",[[["用堆积条形图模拟甘特。","日期轴刻度要连续。"],"用堆积条形图：第一段透明作为偏移，第二段彩色表示工期；横轴设为日期刻度，纵轴是任务名，再加一列今日线辅助查看进度。任务多时按负责人分组配色。"],[["任务有依赖关系。"],"甘特图本身画不出依赖，可在任务名前加编号并用箭头标注前置任务；真要管依赖，建议用专门的项目工具，表格只做展示。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/gantt.py","写入 18 行"]],[["scripts/gantt.py","python",`from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from datetime import date

wb = Workbook(); ws = wb.active
ws.append(["任务", "开始", "工期", "起点"])
rows = [
    ["需求评审", date(2025, 6, 1), 5],
    ["开发", date(2025, 6, 6), 15],
    ["测试", date(2025, 6, 21), 8],
]
base = min(r[1] for r in rows).toordinal()
for name, start, days in rows:
    ws.append([name, start, days, start.toordinal() - base])
chart = BarChart(); chart.type = "bar"; chart.grouping = "stacked"
data = Reference(ws, min_col=4, max_col=4, min_row=1, max_row=4)
chart.add_data(data, titles_from_data=True)
ws.add_chart(chart, "F2")
wb.save("out/项目甘特图.xlsx")
`]]],
  ["da-excel-kpi-score","绩效记分卡",["kpi 打分","权重计分","绩效考核表","加权总分"],["多个指标按权重算总分","做一张考核表","权重不同怎么合成"],["权重之和要为 1。","不同量纲先标准化。"],"各指标先标准化到同一量纲（如百分制），再按权重加权求和得到总分；权重写在独立单元格便于调整。建议同时展示单项得分和总分，避免权重掩盖短板。",[[["权重之和要为 1。","不同量纲先标准化。"],"各指标先标准化到同一量纲（如百分制），再按权重加权求和得到总分；权重写在独立单元格便于调整。建议同时展示单项得分和总分，避免权重掩盖短板。"],[["有人为调分的空间。"],"把评分标准写成区间规则并锁定公式区，只开放自评和事实数据录入；历史版本留存，减少主观争议。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","excel/kpi_score.xlsx","写入 8 行公式"]],[["excel/kpi_score.xlsx","excel",`假设 B、C、D 为三项得分，E、F、G 为权重：

加权总分：
=SUMPRODUCT(B2:D2, E2:G2)

权重校验：
=IF(SUM(E2:G2)=1,"权重正确","权重有误")

排名：
=RANK(H2, H:H)

说明：得分需先标准化到同一量纲。
说明：公式以 Excel 365 为例，低版本可能需数组公式。
把公式填入首行后向下拖拽填充。
注意检查单元格格式，避免文本型数字参与计算。
`]]],
  ["da-excel-random-sample","随机抽样名单",["随机抽取样本","rand","抽样名单","不重复抽样"],["从名单里随机抽 20 个人","抽签不要太集中","做无偏抽样"],["RAND 每次重算会变化。","抽完要固化结果。"],"加一列 RAND() 生成随机数，排序后取前 N 行，再复制粘贴为值固化；不重复抽样用这个办法最直接。量大时用 RANDBETWEEN 加校验去重，或直接 SQL 的 ORDER BY RAND() LIMIT N。",[[["RAND 每次重算会变化。","抽完要固化结果。"],"加一列 RAND() 生成随机数，排序后取前 N 行，再复制粘贴为值固化；不重复抽样用这个办法最直接。量大时用 RANDBETWEEN 加校验去重，或直接 SQL 的 ORDER BY RAND() LIMIT N。"],[["抽样需要分层。"],"先按层分组，每层内部再用随机数抽固定比例，保证结构与总体一致；各层样本量可按比例分配或均等分配，按分析目的定。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/sample.py","写入 18 行"]],[["scripts/sample.py","python",`import pandas as pd

df = pd.read_excel("data/员工名单.xlsx")
df["r"] = pd.Series(range(len(df))).sample(frac=1.0, random_state=42).values
sample = df.sort_values("r").head(20).drop(columns=["r"])
sample.to_excel("out/抽样名单.xlsx", index=False)
assert sample["工号"].is_unique, "样本重复"
print("样本量:", len(sample))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-excel-hash-check","文件一致性校验",["文件比对","md5 校验","数据指纹","传输完整性"],["两个文件是不是一样","传输后有没有损坏","批量校验文件"],["哈希相同内容相同的概率极高。","先比大小再比哈希更快。"],"用 MD5 或 SHA256 给文件算摘要，比对摘要即可确认内容一致；批量场景先比文件大小，大小不同直接判不一致，相同再算哈希，省时省资源。",[[["哈希相同内容相同的概率极高。","先比大小再比哈希更快。"],"用 MD5 或 SHA256 给文件算摘要，比对摘要即可确认内容一致；批量场景先比文件大小，大小不同直接判不一致，相同再算哈希，省时省资源。"],[["担心哈希碰撞。"],"日常校验 MD5 足够；涉及安全或法律证据时用 SHA256，碰撞概率可忽略。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/hash_check.py","写入 18 行"]],[["scripts/hash_check.py","python",`import hashlib
import os

def digest(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()

a, b = "data/新表.xlsx", "data/旧表.xlsx"
if os.path.getsize(a) != os.path.getsize(b):
    print("大小不同，必然不一致")
elif digest(a) == digest(b):
    print("内容一致")
else:
    print("内容不一致")
`]]],
  ["da-excel-large-data","大数据量卡顿处理",["excel 很卡","百万行处理","超出行列限制","拆分成多文件"],["十几万行表格打开就卡","超过 104 万行怎么办","拆分大表"],["先判断瓶颈是计算还是内存。","能不用 excel 就不用。"],"十几万行会明显变慢，先关掉自动计算、删除多余格式和空白行列；超过 104 万行必须拆分或改用 Power Pivot / 数据库。单纯分析和建模建议直接交给 pandas 或 SQL。",[[["先判断瓶颈是计算还是内存。","能不用 excel 就不用。"],"十几万行会明显变慢，先关掉自动计算、删除多余格式和空白行列；超过 104 万行必须拆分或改用 Power Pivot / 数据库。单纯分析和建模建议直接交给 pandas 或 SQL。"],[["业务坚持要用 excel。"],"把明细放 Power Pivot 数据模型，前端只放透视表和切片器；或用 Power Query 按需加载部分数据，兼顾体验和容量。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/split_xlsx.py","写入 20 行"]],[["scripts/split_xlsx.py","python",`import pandas as pd

src = pd.read_csv("data/big.csv", chunksize=500000)
for i, chunk in enumerate(src, 1):
    chunk.to_excel(f"out/part_{i}.xlsx", index=False)
    print("part", i, len(chunk))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
# 大数据量时改用 chunksize 分块读取
# 关键字段先做空值检查
`]]],
  ["da-sql-join-types","JOIN 类型怎么选",["inner join","left join 区别","full outer join","交叉连接"],["两张表关联用哪种 join","左连接会不会丢数据","什么时候用全外连接"],["先想清楚要不要保留没匹配的行。","INNER 会过滤，LEFT 会补 NULL。"],"只关心两边都有的记录用 INNER JOIN；要保留左表全部、右表补空用 LEFT JOIN；需要两边各自独有的记录用 FULL OUTER JOIN；CROSS JOIN 是有意做笛卡尔积时才用，误用会产生爆炸行数。",[[["先想清楚要不要保留没匹配的行。","INNER 会过滤，LEFT 会补 NULL。"],"只关心两边都有的记录用 INNER JOIN；要保留左表全部、右表补空用 LEFT JOIN；需要两边各自独有的记录用 FULL OUTER JOIN；CROSS JOIN 是有意做笛卡尔积时才用，误用会产生爆炸行数。"],[["join 之后行数变多了。"],"多半是右表关联键不唯一导致一对多膨胀；先对右表按关联键去重或聚合再 join，并用 COUNT 对比前后行数验证。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","sql/joins.sql","写入 16 行"]],[["sql/joins.sql","sql",`-- 只保留有订单的用户
SELECT u.user_id, o.order_id
FROM users u
INNER JOIN orders o ON o.user_id = u.user_id;

-- 所有用户，无订单显示 NULL
SELECT u.user_id, o.order_id
FROM users u
LEFT JOIN orders o ON o.user_id = u.user_id;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
`]]],
  ["da-report-narrative","数据分析报告写法",["数据分析报告怎么写","结论先行","汇报给领导","图表要点"],["分析报告怎么组织","怎么用一页说清结论","给管理层的汇报结构"],["先写结论再摆证据。","每一页只讲一件事。"],"报告按「结论 - 关键证据 - 风险与建议」组织：开头一页给出核心判断和数字，正文每页一个观点配一张图，细节放附录。图表标题直接写成结论句，例如「华东区贡献了六成增长」，而不是「各区销售额对比」。",[[["先写结论再摆证据。","每一页只讲一件事。"],"报告按「结论 - 关键证据 - 风险与建议」组织：开头一页给出核心判断和数字，正文每页一个观点配一张图，细节放附录。图表标题直接写成结论句，例如「华东区贡献了六成增长」，而不是「各区销售额对比」。"],[["对方要的是详细过程。"],"正文保持精简，把计算过程、口径说明和原始表放附录或数据字典；管理层看结论，执行层查附录，一份报告服务两类读者。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/report_style.md","写入 14 行"]],[["docs/report_style.md","markdown",`# 报告结构

第一页：结论与建议
- 一句话判断
- 3 个支撑数字
- 建议动作

正文：每页一个观点
- 标题写成结论句
- 一张图 + 一段解释

附录：口径与明细
- 指标定义
- 数据处理说明
> 备注：以上口径需与数据团队确认后固化。
`]]],
  ["da-excel-slicer","透视表切片器联动",["切片器","透视表切片","按月份切换报表","报表联动筛选"],["给透视表加筛选按钮","点一下切换月份","多个透视表联动"],["切片器能统一控制多张透视表。","先建连接再插切片器。"],"在透视表工具里插入切片器，勾选需要筛选的字段；右键报表连接可以把多个透视表绑定到同一组切片器，实现点一下整页联动。日期字段可插入日程表，适合按月周切换。",[[["切片器能统一控制多张透视表。","先建连接再插切片器。"],"在透视表工具里插入切片器，勾选需要筛选的字段；右键报表连接可以把多个透视表绑定到同一组切片器，实现点一下整页联动。日期字段可插入日程表，适合按月周切换。"],[["切片器样式太丑。"],"在切片器设置里改颜色和列数，隐藏没有数据的按钮；把常用组合保存为视图，减少每次重新点的操作。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/slicer.py","写入 14 行"]],[["scripts/slicer.py","python",`from openpyxl import load_workbook

wb = load_workbook("out/月度分析.xlsx")
ws = wb["汇总"]
# openpyxl 原生不支持切片器，改用表格 + 自动筛选模拟
ws.auto_filter.ref = "A1:F50"
wb.save("out/月度分析_筛选.xlsx")
print("已添加表头筛选")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]]
];
