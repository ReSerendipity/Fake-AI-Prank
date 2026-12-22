'use strict';

/**
 * Agent 剧本库：pandas 分析、可视化、销售运营财务、A/B 实验、报表之外的数据工作（第 2 批）。
 * 紧凑行格式：[id, title, triggers, examples, reasoning, answer, variants?, weight?, toolCalls?, files?]
 */

module.exports = [
  ["da-pd-read-sheets","读取 Excel 多 sheet",["读取多个 sheet","excel 多页签","sheet_name","合并多个工作表"],["一个工作簿里有多个月份","把多个 sheet 合成一个表","只读其中几个页签"],["先看清有哪些 sheet。","sheet_name=None 会全部读出。"],"用 pd.read_excel(path, sheet_name=None) 一次拿到所有 sheet 的字典，再按需 concat；指定 index 可只读部分页签。字段不一致时先各自清洗再合并，别直接堆叠。",[[["先看清有哪些 sheet。","sheet_name=None 会全部读出。"],"用 pd.read_excel(path, sheet_name=None) 一次拿到所有 sheet 的字典，再按需 concat；指定 index 可只读部分页签。字段不一致时先各自清洗再合并，别直接堆叠。"],[["各 sheet 列名不完全一样。"],"先遍历打印每个 sheet 的列名和行数，找出差异后统一改名或用 usecols 选取公共列，最后再合并，能避免静默错位。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/read_sheets.py","写入 20 行"]],[["scripts/read_sheets.py","python",`import pandas as pd

path = "data/月度台账.xlsx"
sheets = pd.read_excel(path, sheet_name=None)
print("sheet 列表:", list(sheets.keys()))

frames = []
for name, df in sheets.items():
    if name.startswith("说明"):
        continue
    df["来源sheet"] = name
    frames.append(df)

all_df = pd.concat(frames, ignore_index=True)
print("合并后行数:", len(all_df))
all_df.to_excel("out/合并台账.xlsx", index=False)
`]]],
  ["da-pd-missing","缺失值处理",["缺失值处理","缺失值填充","dropna","缺失率统计"],["一列有三成是空的","怎么去掉缺失行","空值用均值还是中位数"],["先看缺失是不是随机的。","删除永远放最后。"],"先算每列缺失率和缺失分布，判断是随机缺失还是与业务相关；少量缺失可用均值、中位数或前后值填充，大量缺失考虑单独标记或建模插补。直接 dropna 容易把信息一起丢掉。",[[["先看缺失是不是随机的。","删除永远放最后。"],"先算每列缺失率和缺失分布，判断是随机缺失还是与业务相关；少量缺失可用均值、中位数或前后值填充，大量缺失考虑单独标记或建模插补。直接 dropna 容易把信息一起丢掉。"],[["缺失有明显规律。"],"说明缺失本身携带信息，比如某些渠道天然没有该字段；这时应新增「是否缺失」标记列，让模型或报表能区分，而不是简单填平。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/missing.py","写入 20 行"]],[["scripts/missing.py","python",`import pandas as pd

df = pd.read_csv("data/orders.csv")
rate = df.isna().mean().sort_values(ascending=False)
print(rate.head(10))

num_cols = df.select_dtypes("number").columns
df[num_cols] = df[num_cols].fillna(df[num_cols].median())
df["地址_缺失"] = df["地址"].isna().astype(int)
df = df.dropna(subset=["订单号"])
print("剩余行数:", len(df))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-pd-duplicate","重复行与判重",["重复行处理","pandas 去重","keep 参数","判重字段"],["按订单号去掉重复","保留最新的一条","哪些列参与判重"],["判重键要先和业务确认。","keep 决定留哪条。"],"用 df.duplicated(subset=键列表, keep=\"first\"/\"last\") 找重复，drop_duplicates 删除；保留哪条取决于业务规则，常配合先按时间排序再 keep=\"last\"。删前先看重复量占比。",[[["判重键要先和业务确认。","keep 决定留哪条。"],"用 df.duplicated(subset=键列表, keep=\"first\"/\"last\") 找重复，drop_duplicates 删除；保留哪条取决于业务规则，常配合先按时间排序再 keep=\"last\"。删前先看重复量占比。"],[["重复是有意义的多次记录。"],"同一用户的多笔订单本来就该重复出现，不能按用户去重；先明确粒度，再决定用哪些列当唯一键。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/dedupe_pd.py","写入 18 行"]],[["scripts/dedupe_pd.py","python",`import pandas as pd

df = pd.read_csv("data/log.csv", parse_dates=["ts"])
df = df.sort_values("ts")
dup = df[df.duplicated(subset=["uid", "event"], keep=False)]
print("疑似重复:", len(dup))

clean = df.drop_duplicates(subset=["uid", "event"], keep="last")
print("去重后:", len(clean))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-pd-dtype","类型转换与日期解析",["pandas 类型推断","astype","日期类型","字符串转数值"],["金额列是文本算不了","日期读进来是数字","把百分号转成小数"],["先看原始 dtype。","转换失败比报错更可怕。"],"导入后先 df.dtypes 检查类型；用 astype 转数值，pd.to_datetime 转日期，errors=\"coerce\" 把无法解析的变成 NaT 便于排查；带千分位或百分号的文本要先替换符号再转。",[[["先看原始 dtype。","转换失败比报错更可怕。"],"导入后先 df.dtypes 检查类型；用 astype 转数值，pd.to_datetime 转日期，errors=\"coerce\" 把无法解析的变成 NaT 便于排查；带千分位或百分号的文本要先替换符号再转。"],[["转出来一堆 NaN。"],"打印转换前后为空的样本，定位是货币符号、全角字符还是异常单位；清洗要针对真实样本写，不要凭想象。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/dtypes.py","写入 20 行"]],[["scripts/dtypes.py","python",`import pandas as pd

df = pd.read_csv("data/sales.csv", dtype=str)
df["amount"] = (
    df["amount"].str.replace(",", "", regex=False)
    .str.replace("¥", "", regex=False)
    .astype(float)
)
df["date"] = pd.to_datetime(df["date"], errors="coerce")
print(df.dtypes)
print("日期解析失败:", df["date"].isna().sum())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-pd-apply","apply 与自定义列",["apply 自定义列","逐行计算","lambda 生成列","Series apply"],["根据两列算一个新列","写个复杂规则打标","不用 for 循环处理"],["能向量化就别 apply。","简单规则优先用内置运算。"],"df[\"新列\"] = df.apply(lambda r: ..., axis=1) 适合规则复杂的场景；如果只是简单条件赋值，用 np.where 或布尔索引更快。apply 逐行执行，数据量大时会明显变慢。",[[["能向量化就别 apply。","简单规则优先用内置运算。"],"df[\"新列\"] = df.apply(lambda r: ..., axis=1) 适合规则复杂的场景；如果只是简单条件赋值，用 np.where 或布尔索引更快。apply 逐行执行，数据量大时会明显变慢。"],[["规则越来越复杂。"],"把规则拆成多个中间列分步计算，比塞进一个大 lambda 好调试；逻辑稳定后再考虑用 numba 或向量化重写。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/apply_demo.py","写入 18 行"]],[["scripts/apply_demo.py","python",`import pandas as pd
import numpy as np

df = pd.read_csv("data/score.csv")
df["等级"] = np.where(
    df["分数"] >= 90, "优",
    np.where(df["分数"] >= 75, "良",
             np.where(df["分数"] >= 60, "合格", "不合格")),
)
def bonus(row):
    return row["分数"] * row["系数"]
df["加分"] = df.apply(bonus, axis=1)
print(df.head())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
`]]],
  ["da-pd-groupby","groupby 分组聚合",["groupby 聚合","分组求和","多列分组","聚合函数"],["按渠道汇总销量","每个用户的订单数","同时算最大最小"],["先明确分组键和聚合口径。","as_index 决定是否保留索引。"],"df.groupby(\"渠道\")[\"金额\"].sum() 是最常见写法；多个聚合用 agg({\"列\": [\"sum\",\"mean\",\"count\"]})；多列分组传列表即可。分组键含缺失时默认丢弃，可加 dropna=False 保留。",[[["先明确分组键和聚合口径。","as_index 决定是否保留索引。"],"df.groupby(\"渠道\")[\"金额\"].sum() 是最常见写法；多个聚合用 agg({\"列\": [\"sum\",\"mean\",\"count\"]})；多列分组传列表即可。分组键含缺失时默认丢弃，可加 dropna=False 保留。"],[["想要分组内排名。"],"用 groupby().rank() 或 transform 保持原行数；注意 method 参数决定同值处理，排业绩一般用 min 或 dense。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/groupby.py","写入 20 行"]],[["scripts/groupby.py","python",`import pandas as pd

df = pd.read_csv("data/orders.csv")
g = df.groupby(["渠道", "月份"])["金额"].agg(
    ["sum", "mean", "count"]
).reset_index()
g.columns = ["渠道", "月份", "总额", "客单价", "订单数"]

top = g.groupby("渠道")["总额"].transform("max")
g["是否本渠道最高"] = g["总额"] == top
print(g.sort_values("总额", ascending=False).head())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-pd-merge","merge 多表关联",["merge 关联","pandas 多表合并","左连接","on 与 how"],["用户表和订单表拼起来","按 id 对应两张表","关联后行数对不上"],["先确认关联键唯一性。","how 决定保留谁。"],"pd.merge(左, 右, on=\"id\", how=\"left\") 等价于 SQL 的 JOIN；左连接保留全部左表，内连接只留匹配项。行数变多通常是右表键重复导致一对多膨胀，需先聚合去重。",[[["先确认关联键唯一性。","how 决定保留谁。"],"pd.merge(左, 右, on=\"id\", how=\"left\") 等价于 SQL 的 JOIN；左连接保留全部左表，内连接只留匹配项。行数变多通常是右表键重复导致一对多膨胀，需先聚合去重。"],[["键的名字两边不一样。"],"用 left_on 和 right_on 分别指定两侧键名；关联后及时检查重复行和未匹配数量，避免静默出错。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/merge.py","写入 20 行"]],[["scripts/merge.py","python",`import pandas as pd

users = pd.read_csv("data/users.csv")
orders = pd.read_csv("data/orders.csv")
print("users:", users["user_id"].is_unique)
print("orders:", orders["order_id"].is_unique)

m = pd.merge(users, orders, left_on="user_id", right_on="uid", how="left")
print("关联后:", len(m))
print("未匹配订单:", m["user_id"].isna().sum())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-pd-concat","concat 纵向合并",["concat 纵向合并","多表堆叠","追加数据行","union 数据"],["把 12 张月表摞起来","结构相同的表合并","给每个文件加来源列"],["列顺序要一致。","ignore_index 重置索引。"],"pd.concat([df1, df2, ...], ignore_index=True) 纵向堆叠；结构相同时最省事。字段顺序不同会按列名对齐，但同名不同义时要先改名；建议循环读取并打上来源标记。",[[["列顺序要一致。","ignore_index 重置索引。"],"pd.concat([df1, df2, ...], ignore_index=True) 纵向堆叠；结构相同时最省事。字段顺序不同会按列名对齐，但同名不同义时要先改名；建议循环读取并打上来源标记。"],[["列名相同但含义不同。"],"合并前先统一字段名或在循环里 rename，并在列名前加前缀区分来源；否则 concat 会把不同含义的数据混进同一列。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/concat.py","写入 18 行"]],[["scripts/concat.py","python",`import pandas as pd
from pathlib import Path

files = sorted(Path("data/months").glob("*.csv"))
frames = []
for f in files:
    part = pd.read_csv(f)
    part["来源文件"] = f.stem
    frames.append(part)

all_df = pd.concat(frames, ignore_index=True)
print("合计:", len(all_df))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
`]]],
  ["da-pd-pivot","pivot_table 透视",["pivot_table","透视表 pandas","行列互换","值字段设置"],["把月份变成列","做一张交叉汇总表","行是部门列是月份"],["先定行、列、值。","aggfunc 要和值的类型匹配。"],"pd.pivot_table(df, index=\"部门\", columns=\"月份\", values=\"金额\", aggfunc=\"sum\", fill_value=0) 一行搞定交叉汇总；多值多聚合可传字典。行列表达顺序决定层级，margins=True 加总计。",[[["先定行、列、值。","aggfunc 要和值的类型匹配。"],"pd.pivot_table(df, index=\"部门\", columns=\"月份\", values=\"金额\", aggfunc=\"sum\", fill_value=0) 一行搞定交叉汇总；多值多聚合可传字典。行列表达顺序决定层级，margins=True 加总计。"],[["想要占比而不是绝对值。"],"先 pivot 得到绝对值表，再除以行或列总计；或者用 groupby + transform 一步生成占比列，注意分母口径要和报表一致。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/pivot.py","写入 18 行"]],[["scripts/pivot.py","python",`import pandas as pd

df = pd.read_csv("data/cost.csv")
p = pd.pivot_table(
    df, index="部门", columns="月份", values="金额",
    aggfunc="sum", fill_value=0, margins=True,
)
ratio = p.div(p.loc["All"], axis=1)
print(ratio.round(3))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-pd-resample","时间序列重采样",["resample 重采样","按周汇总","时间序列频率","降采样"],["日数据变成周数据","按小时统计访问量","补齐时间索引"],["索引必须是日期类型。","先 asfreq 再聚合。"],"把时间列设为索引后，df.resample(\"W\").sum() 按周汇总，\"M\" 表示月末、\"Q\" 表示季度；降采样用 mean/sum，升采样用 ffill 或插值。缺日期先用 asfreq 暴露出来。",[[["索引必须是日期类型。","先 asfreq 再聚合。"],"把时间列设为索引后，df.resample(\"W\").sum() 按周汇总，\"M\" 表示月末、\"Q\" 表示季度；降采样用 mean/sum，升采样用 ffill 或插值。缺日期先用 asfreq 暴露出来。"],[["想要自然周而不是周日结束。"],"用 resample(\"W-MON\") 让一周以周一结束，口径和数据团队的周定义保持一致，避免周环比错位。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/resample.py","写入 18 行"]],[["scripts/resample.py","python",`import pandas as pd

df = pd.read_csv("data/pv.csv", parse_dates=["dt"])
df = df.set_index("dt")
weekly = df.resample("W-MON").agg({"pv": "sum", "uv": "mean"})
daily = df.asfreq("D")
print(weekly.tail())
print("缺失日期数:", daily["pv"].isna().sum())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-pd-rolling","滑动窗口计算",["rolling 滑动窗口","移动平均 pandas","窗口计算","累积求和"],["算 7 日移动平均","最近 30 天的和","平滑曲线"],["窗口边缘会不足。","min_periods 控制最小样本。"],"df[\"金额\"].rolling(7).mean() 计算 7 期移动平均，窗口内数据不足时为 NaN，可用 min_periods=1 放宽；cumsum 做累计值。时间索引下可用 rolling(\"7D\") 按实际天数开窗。",[[["窗口边缘会不足。","min_periods 控制最小样本。"],"df[\"金额\"].rolling(7).mean() 计算 7 期移动平均，窗口内数据不足时为 NaN，可用 min_periods=1 放宽；cumsum 做累计值。时间索引下可用 rolling(\"7D\") 按实际天数开窗。"],[["数据有断档。"],"按位置开窗会把断档前后的数据混在一起，时间索引下改用 rolling(\"7D\") 并先 asfreq 补齐日期，保证窗口长度真实。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/rolling.py","写入 18 行"]],[["scripts/rolling.py","python",`import pandas as pd

df = pd.read_csv("data/sales.csv", parse_dates=["dt"]).set_index("dt")
df["ma7"] = df["amount"].rolling(7, min_periods=3).mean()
df["ma30"] = df["amount"].rolling("30D").mean()
df["cum"] = df["amount"].cumsum()
print(df.tail())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
# 大数据量时改用 chunksize 分块读取
`]]],
  ["da-pd-pct-change","同环比与变化率",["pct_change","同环比 pandas","变化率","增长率 pandas"],["算每月环比","今年对比去年","变化幅度排序"],["基期为 0 会得到 inf。","注意正负号含义。"],"df[\"金额\"].pct_change() 直接算环比，periods=12 可做同比；结果为小数，乘 100 显示百分比。基期为 0 会产生 inf，用 replace 或 clip 处理，汇报时说明口径。",[[["基期为 0 会得到 inf。","注意正负号含义。"],"df[\"金额\"].pct_change() 直接算环比，periods=12 可做同比；结果为小数，乘 100 显示百分比。基期为 0 会产生 inf，用 replace 或 clip 处理，汇报时说明口径。"],[["基期有正有负。"],"跨正负时增长率会失真，改用绝对变化量或只统计同符号区间；汇报里注明当基期为负时用差值而非比率。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/pct.py","写入 18 行"]],[["scripts/pct.py","python",`import pandas as pd

df = pd.read_csv("data/gmv.csv", parse_dates=["month"])
df = df.sort_values("month").set_index("month")
df["mom"] = df["gmv"].pct_change().round(4)
df["yoy"] = df["gmv"].pct_change(periods=12).round(4)
df["abs_gap"] = df["gmv"].diff()
print(df.tail(6))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-pd-cut","分箱与离散化",["cut 分箱","qcut 分位","离散化","分段打标签"],["把年龄分成几段","按成绩分档","等频分箱"],["先定边界含义。","等宽和等频选一个。"],"pd.cut(值, bins=[...], labels=[...]) 按自定义边界分箱，适合业务已有档位；pd.qcut(值, q=5) 按分位数等频切分，每档人数相近。分箱后先统计每档数量确认分布合理。",[[["先定边界含义。","等宽和等频选一个。"],"pd.cut(值, bins=[...], labels=[...]) 按自定义边界分箱，适合业务已有档位；pd.qcut(值, q=5) 按分位数等频切分，每档人数相近。分箱后先统计每档数量确认分布合理。"],[["边界值归属容易搞错。"],"cut 默认左开右闭，注意最小值是否被包含；可用 right=False 或把边界微调 0.001，并对边界样本抽查验证。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/binning.py","写入 20 行"]],[["scripts/binning.py","python",`import pandas as pd

df = pd.read_csv("data/age.csv")
df["年龄段"] = pd.cut(
    df["age"], bins=[0, 18, 30, 45, 60, 120],
    labels=["未成年", "青年", "中青年", "中年", "老年"],
)
df["消费五分位"] = pd.qcut(df["amount"], q=5, labels=["低", "中低", "中", "中高", "高"])
print(df["年龄段"].value_counts().sort_index())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-pd-str","字符串方法",["str 方法","字符串处理 pandas","提取正则","split expand"],["从文本里抽出数字","按分隔符拆开成一列","统一大小写空格"],["先 astype(str)。","正则提取返回 DataFrame。"],"Series.str.strip() 去空格，str.contains() 做模糊筛选，str.extract(pat) 按正则抽字段，str.split(\",\", expand=True) 拆成多列。处理前统一 astype(str)，避免 None 报错。",[[["先 astype(str)。","正则提取返回 DataFrame。"],"Series.str.strip() 去空格，str.contains() 做模糊筛选，str.extract(pat) 按正则抽字段，str.split(\",\", expand=True) 拆成多列。处理前统一 astype(str)，避免 None 报错。"],[["正则写起来太绕。"],"先用 str.split 处理简单分隔场景，只有模式复杂时才上正则；把正则写在配置里并配几个样例测试，方便复用。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/str_ops.py","写入 20 行"]],[["scripts/str_ops.py","python",`import pandas as pd

df = pd.read_csv("data/raw.csv", dtype=str)
df["电话"] = df["联系"].str.extract(r"(\\d{11})")[0]
parts = df["姓名工号"].str.split("-", n=1, expand=True)
parts.columns = ["姓名", "工号"]
df = pd.concat([df.drop(columns=["姓名工号"]), parts], axis=1)
df["邮箱"] = df["邮箱"].str.lower().str.strip()
print(df.head())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-pd-category","category 类型",["category 类型","分类数据","有序类别","内存优化 category"],["字符串列占内存太大","类别有顺序怎么存","减少重复字符串开销"],["低基数列收益最大。","有序类别要显式声明。"],"把重复值多的字符串列转成 category 能显著降低内存、加快 groupby；df[\"col\"].astype(\"category\")。有业务顺序时用 pd.Categorical(..., ordered=True) 并指定 categories 顺序，排序才正确。",[[["低基数列收益最大。","有序类别要显式声明。"],"把重复值多的字符串列转成 category 能显著降低内存、加快 groupby；df[\"col\"].astype(\"category\")。有业务顺序时用 pd.Categorical(..., ordered=True) 并指定 categories 顺序，排序才正确。"],[["转完 category 不能直接 append 字符串。"],"新增值不在既有 categories 里会变成 NaN；要么先 add_categories，要么用_categories 更新，导出报表前记得转回对象类型。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/category.py","写入 16 行"]],[["scripts/category.py","python",`import pandas as pd

df = pd.read_csv("data/log.csv")
df["level"] = pd.Categorical(
    df["level"], categories=["低", "中", "高"], ordered=True
)
print(df.memory_usage(deep=True).sum() // 1024, "KB")
print(df.sort_values("level").head())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-pd-chunk","大文件分块读取",["分块读取","大文件读取","chunksize","流式处理 csv"],["几个 G 的 csv 打不开","内存不够读大表","边读边统计"],["先定每块要算什么。","分块之间保持状态。"],"pd.read_csv(path, chunksize=50000) 返回迭代器，逐块处理后再汇总，内存只占一块；聚合类任务每块算中间量再合并。需要全局排序时此法不适用，应改数据库。",[[["先定每块要算什么。","分块之间保持状态。"],"pd.read_csv(path, chunksize=50000) 返回迭代器，逐块处理后再汇总，内存只占一块；聚合类任务每块算中间量再合并。需要全局排序时此法不适用，应改数据库。"],[["需要去重这种全局操作。"],"分块只能做局部去重，全局去重要么借助数据库的 distinct，要么先分块落盘再外部排序；提前想清楚任务是否真的可分块。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/chunk.py","写入 20 行"]],[["scripts/chunk.py","python",`import pandas as pd

total = 0
count = 0
for chunk in pd.read_csv("data/big.csv", chunksize=50000):
    total += chunk["amount"].sum()
    count += len(chunk)

print("行数:", count)
print("总额:", round(total, 2))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-pd-to-excel","导出 Excel 与多 sheet",["导出 excel","to_excel","多 sheet 写入","带格式导出"],["把结果存成 xlsx","一个文件放多张表","导出时保留表头样式"],["openpyxl 负责写公式和格式。","大数据量用 xlsxwriter 更快。"],"df.to_excel(\"out.xlsx\", index=False) 基础导出；多 sheet 用 pd.ExcelWriter 配合 mode 管理；要写公式、条件格式就借助 openpyxl 引擎二次加工。注意 nan 会写成空白单元格。",[[["openpyxl 负责写公式和格式。","大数据量用 xlsxwriter 更快。"],"df.to_excel(\"out.xlsx\", index=False) 基础导出；多 sheet 用 pd.ExcelWriter 配合 mode 管理；要写公式、条件格式就借助 openpyxl 引擎二次加工。注意 nan 会写成空白单元格。"],[["导出的日期变成数字。"],"写入前把 datetime 列转成字符串，或用 ExcelWriter 的 datetime_format 参数指定格式；打开后抽查几行确认格式符合预期。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/to_excel.py","写入 20 行"]],[["scripts/to_excel.py","python",`import pandas as pd

summary = pd.read_csv("data/summary.csv")
detail = pd.read_csv("data/detail.csv")

with pd.ExcelWriter("out/report.xlsx", engine="openpyxl") as w:
    summary.to_excel(w, sheet_name="汇总", index=False)
    detail.to_excel(w, sheet_name="明细", index=False)

print("导出完成")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-pd-chain","链式写法与可读性",["链式写法","方法链","pipe 管道","链式写法规范"],["一行太长看不清","想把清洗步骤串起来","方法链怎么写"],["每一步都要可追踪。","别为了优雅牺牲可调试性。"],"把清洗步骤写成 df.assign(...).query(...).rename(...) 的链式调用，结构清晰；复杂分支用 pipe 传入自定义函数。调试时拆成临时变量，定位问题后再接回链上。",[[["每一步都要可追踪。","别为了优雅牺牲可调试性。"],"把清洗步骤写成 df.assign(...).query(...).rename(...) 的链式调用，结构清晰；复杂分支用 pipe 传入自定义函数。调试时拆成临时变量，定位问题后再接回链上。"],[["链式报错误导行号。"],"在关键节点用 pipe(print) 或拆步输出形状，先确认每步结果再合并；生产代码保留必要中间变量更省心。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/chain.py","写入 18 行"]],[["scripts/chain.py","python",`import pandas as pd

df = (
    pd.read_csv("data/order.csv")
    .assign(金额=lambda x: x["price"] * x["qty"])
    .query("金额 > 0")
    .rename(columns={"qty": "数量"})
)
print(df.shape)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-pd-vectorize","向量化替代循环",["向量化加速","避免循环","numpy 向量化","性能对比"],["for 循环跑得太慢","几千行算了十分钟","怎么用向量运算"],["先测再优化。","绝大多数场景不用手写循环。"],"把逐行 Python 循环改成 Series/DataFrame 的内置运算，底层由 numpy 批量完成，通常快几十倍；条件赋值用 np.where/np.select，分组统计用 groupby。优化前先用 %timeit 测出真正的瓶颈。",[[["先测再优化。","绝大多数场景不用手写循环。"],"把逐行 Python 循环改成 Series/DataFrame 的内置运算，底层由 numpy 批量完成，通常快几十倍；条件赋值用 np.where/np.select，分组统计用 groupby。优化前先用 %timeit 测出真正的瓶颈。"],[["向量化后反而更难读。"],"保留一层封装函数并写清注释，速度要紧的场景再上 numba；可读性和性能不可兼得时，先选可读性，除非确实成为瓶颈。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/vectorize.py","写入 20 行"]],[["scripts/vectorize.py","python",`import pandas as pd
import numpy as np

df = pd.read_csv("data/score.csv")
slow = []
for _, r in df.iterrows():
    slow.append(r["a"] * 2 + r["b"])

fast = df["a"] * 2 + df["b"]
df["c"] = np.select(
    [fast > 100, fast > 60], ["高", "中"], default="低"
)
print(df.head())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
`]]],
  ["da-pd-memory","内存优化",["内存优化","dtype 压缩","减少内存占用","category 省内存"],["读进来就爆内存","数字列能不能小一点","字符串列太多"],["先看 memory_usage。","按需选精度。"],"用 df.memory_usage(deep=True) 找出占内存的大头；整数转 int32/int16、浮点转 float32、低基数字符串转 category；只读需要的列用 usecols，分批处理再导出。",[[["先看 memory_usage。","按需选精度。"],"用 df.memory_usage(deep=True) 找出占内存的大头；整数转 int32/int16、浮点转 float32、低基数字符串转 category；只读需要的列用 usecols，分批处理再导出。"],[["优化后计算出现溢出。"],"压缩 dtype 前先确认值域，比如把订单数转 int8 遇到大值会溢出；宁可保守选 int32，也别为省内存埋 bug。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/memory.py","写入 18 行"]],[["scripts/memory.py","python",`import pandas as pd

df = pd.read_csv("data/log.csv")
print(df.memory_usage(deep=True).sort_values().tail())

df["uid"] = df["uid"].astype("int32")
df["channel"] = df["channel"].astype("category")
df["amount"] = df["amount"].astype("float32")
print(df.memory_usage(deep=True).sum() // 1024, "KB")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-pd-sample","抽样与数据集划分",["随机抽样","sample 分层","训练测试集划分","可复现抽样"],["抽一部分做分析","训练集和测试集怎么分","每次抽样结果不一样"],["随机种子保证可复现。","划分要在清洗之前想好。"],"df.sample(n=1000, random_state=42) 可复现抽样；分层抽样用 groupby(\"层\").sample(frac=0.2) 保证各层比例；建模时用 train_test_split 划分并按需 stratify 保持类别分布。",[[["随机种子保证可复现。","划分要在清洗之前想好。"],"df.sample(n=1000, random_state=42) 可复现抽样；分层抽样用 groupby(\"层\").sample(frac=0.2) 保证各层比例；建模时用 train_test_split 划分并按需 stratify 保持类别分布。"],[["划分后信息和标签泄漏。"],"先把抽样或划分基于用户 ID 而不是行，避免同一用户同时出现在训练和测试集；时间序列则必须按时间切分。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/sample_split.py","写入 20 行"]],[["scripts/sample_split.py","python",`import pandas as pd
from sklearn.model_selection import train_test_split

df = pd.read_csv("data/user.csv")
train, test = train_test_split(
    df, test_size=0.2, random_state=42, stratify=df["label"]
)
print("训练集:", len(train), "测试集:", len(test))
print(test["label"].value_counts(normalize=True))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-pd-melt","melt 宽表转长表",["melt 宽转长","长表转换","逆透视 pandas","宽表拆分"],["每个月一列想变成行","把多列指标拆成键值","宽表不方便画图"],["先定哪些列是标识列。","var_name 命名属性列。"],"pd.melt(df, id_vars=[\"门店\"], value_vars=[\"1月\",\"2月\"], var_name=\"月份\", value_name=\"销售额\") 把宽表转成长表，便于画图和聚合；转完检查行数等于原行数乘月份数。",[[["先定哪些列是标识列。","var_name 命名属性列。"],"pd.melt(df, id_vars=[\"门店\"], value_vars=[\"1月\",\"2月\"], var_name=\"月份\", value_name=\"销售额\") 把宽表转成长表，便于画图和聚合；转完检查行数等于原行数乘月份数。"],[["只想转部分列。"],"只把需要分析的列放进 value_vars，其余指标保留或另作处理；不确定就先全转，再用 query 筛选关注的指标。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/melt.py","写入 18 行"]],[["scripts/melt.py","python",`import pandas as pd

df = pd.read_csv("data/wide.csv")
long = pd.melt(
    df, id_vars=["门店"],
    value_vars=["1月", "2月", "3月"],
    var_name="月份", value_name="销售额",
)
print(long.head(6))
print("行数:", len(long))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-pd-crosstab","交叉表与占比",["crosstab 交叉表","频次统计","占比表","列联表"],["看不同渠道的购买频次","做一张人群分布表","行百分比怎么算"],["normalize 控制占比方向。","margins 加合计。"],"pd.crosstab(df[\"渠道\"], df[\"是否购买\"], margins=True) 快速出交叉表；normalize=\"index\" 按行算占比、\"columns\" 按列、\"all\" 按整体。再叠加 describe 或卡方检验做进一步解读。",[[["normalize 控制占比方向。","margins 加合计。"],"pd.crosstab(df[\"渠道\"], df[\"是否购买\"], margins=True) 快速出交叉表；normalize=\"index\" 按行算占比、\"columns\" 按列、\"all\" 按整体。再叠加 describe 或卡方检验做进一步解读。"],[["想看统计显著性。"],"交叉表只描述现象，显著性要用卡方检验；样本量很小时谨慎解释百分比，必要时用 Fisher 精确检验。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/crosstab.py","写入 18 行"]],[["scripts/crosstab.py","python",`import pandas as pd

df = pd.read_csv("data/orders.csv")
ct = pd.crosstab(df["channel"], df["paid"], margins=True)
ratio = pd.crosstab(df["channel"], df["paid"], normalize="index")
print(ct)
print((ratio * 100).round(1))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
# 大数据量时改用 chunksize 分块读取
`]]],
  ["da-pd-datetime","时间字段处理",["dt 访问器","提取年月日","时间差计算","时区转换"],["拆出年份和月份","算两个日期差几天","把时间转成北京时间"],["先统一时区再计算。","dt 访问器只对 datetime 有效。"],"df[\"ts\"].dt.year / month / dayofweek 直接取分量；两列相减得到 Timedelta，dt.days 取天数；时区用 dt.tz_localize 声明再 tz_convert 转换。跨时区分析前务必统一到同一时区。",[[["先统一时区再计算。","dt 访问器只对 datetime 有效。"],"df[\"ts\"].dt.year / month / dayofweek 直接取分量；两列相减得到 Timedelta，dt.days 取天数；时区用 dt.tz_localize 声明再 tz_convert 转换。跨时区分析前务必统一到同一时区。"],[["数据里混了不同时区。"],"先抽查时间分布和来源渠道，按来源各自 local 化后再统一转换；不确定时区时不要猜，先保留原始时间并加时区列。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/datetime_pd.py","写入 20 行"]],[["scripts/datetime_pd.py","python",`import pandas as pd

df = pd.read_csv("data/event.csv", parse_dates=["ts"])
df["年"] = df["ts"].dt.year
df["月"] = df["ts"].dt.month
df["星期"] = df["ts"].dt.dayofweek
df["北京"] = df["ts"].dt.tz_localize("UTC").dt.tz_convert("Asia/Shanghai")
delta = (df["ts"] - df["ts"].min()).dt.days
print(df[["ts", "年", "月", "星期"]].head())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-pd-index","索引对齐与重置",["索引对齐","reindex","按索引取值","重置索引"],["两个序列对不上","按位置取某一行","groupby 后想变回普通列"],["pandas 运算按索引对齐。","set_index 前先想清楚粒度。"],"DataFrame 的运算默认按索引对齐，索引不一致会产生 NaN；reset_index() 把索引变回列，set_index() 反之。reindex 可强制对齐到指定索引并用 ffill 补齐缺失。",[[["pandas 运算按索引对齐。","set_index 前先想清楚粒度。"],"DataFrame 的运算默认按索引对齐，索引不一致会产生 NaN；reset_index() 把索引变回列，set_index() 反之。reindex 可强制对齐到指定索引并用 ffill 补齐缺失。"],[["合并后出现意料外的 NaN。"],"八成是两边索引或键的类型不一致（一个是 int 一个是 str），先统一 dtype 再关联；同时打印索引重复情况。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/index_align.py","写入 16 行"]],[["scripts/index_align.py","python",`import pandas as pd

a = pd.Series([1, 2, 3], index=["x", "y", "z"])
b = pd.Series([10, 20], index=["y", "z"])
print(a + b)

c = a.reset_index()
c.columns = ["key", "value"]
print(c)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-mpl-line","matplotlib 折线图",["matplotlib 折线图","画趋势图","折线样式","多线对比"],["画一年的销量趋势","多条线放一张图","折线怎么平滑"],["先确认 x 轴是否排序。","系列别太多。"],"plt.plot(x, y) 基础折线；多系列循环绘制并用 label + legend 标注；线条超过 5 条建议拆分或突出关键系列。x 轴为日期时让 matplotlib 自动格式化，避免标签重叠。",[[["先确认 x 轴是否排序。","系列别太多。"],"plt.plot(x, y) 基础折线；多系列循环绘制并用 label + legend 标注；线条超过 5 条建议拆分或突出关键系列。x 轴为日期时让 matplotlib 自动格式化，避免标签重叠。"],[["曲线抖动看不出趋势。"],"先做移动平均再画，或者把原始值降低透明度叠加在平滑线上；坐标轴别从非零开始截断，容易夸大波动。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/line.py","写入 20 行"]],[["scripts/line.py","python",`import matplotlib.pyplot as plt
import pandas as pd

df = pd.read_csv("data/sales.csv", parse_dates=["dt"])
df["ma7"] = df["amount"].rolling(7).mean()

fig, ax = plt.subplots(figsize=(10, 4))
ax.plot(df["dt"], df["amount"], color="#ccc", alpha=0.5, label="日销")
ax.plot(df["dt"], df["ma7"], color="#e07", linewidth=2, label="7 日均线")
ax.set_title("月度销售趋势")
ax.legend()
fig.tight_layout()
fig.savefig("out/trend.png", dpi=160)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
`]]],
  ["da-mpl-bar","柱状图对比",["bar 柱状图","bar 对比","横向条形","排序展示"],["各渠道销量对比","想做横向条形图","类别太多怎么排"],["先排序再画。","横向适合长名称。"],"plt.bar(x, height) 竖向、plt.barh(y, width) 横向；先按数值排序，配色只用一个主色加灰色陪衬。类别超过 15 个时拆分或改为表格，否则标签挤成一团。",[[["先排序再画。","横向适合长名称。"],"plt.bar(x, height) 竖向、plt.barh(y, width) 横向；先按数值排序，配色只用一个主色加灰色陪衬。类别超过 15 个时拆分或改为表格，否则标签挤成一团。"],[["想让柱子显示数值。"],"用 bar_label 或在柱顶 annotate 写数值，保留一位小数；百分比类指标加上基准线，读者更容易判断高低。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/bar.py","写入 18 行"]],[["scripts/bar.py","python",`import matplotlib.pyplot as plt
import pandas as pd

df = pd.read_csv("data/channel.csv").sort_values("amount")
fig, ax = plt.subplots(figsize=(8, 5))
ax.barh(df["channel"], df["amount"], color="#48c")
ax.bar_label(ax.containers[0], fmt="%.0f", padding=3)
ax.set_title("各渠道销售额")
fig.tight_layout()
fig.savefig("out/channel.png", dpi=160)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-mpl-dual-axis","双轴图",["双轴图","次坐标轴","两个量纲","twinx"],["销量和增速放一张图","两个单位不同的指标","次坐标怎么用"],["两个量纲必须分开轴。","双轴容易被误读。"],"ax2 = ax.twinx() 建立次坐标，把量纲差异大的两个指标分开；颜色与轴线对应，并在图例里标清。双轴容易制造视觉误导，能用两张子图表达就别强行合并。",[[["两个量纲必须分开轴。","双轴容易被误读。"],"ax2 = ax.twinx() 建立次坐标，把量纲差异大的两个指标分开；颜色与轴线对应，并在图例里标清。双轴容易制造视觉误导，能用两张子图表达就别强行合并。"],[["两根线交叉被误读成相关。"],"双轴上的交点没有统计含义，务必在标题或注释里说明两条轴相互独立；也可以改用指数化（基准=100）的方式对比。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/dual_axis.py","写入 20 行"]],[["scripts/dual_axis.py","python",`import matplotlib.pyplot as plt
import pandas as pd

df = pd.read_csv("data/kpi.csv")
fig, ax = plt.subplots(figsize=(9, 4))
ax.bar(df["month"], df["orders"], color="#48c")
ax.set_ylabel("订单数")
ax2 = ax.twinx()
ax2.plot(df["month"], df["gmv"], color="#e07", marker="o")
ax2.set_ylabel("GMV")
ax.set_title("订单与 GMV 双轴对比")
fig.tight_layout()
fig.savefig("out/dual.png", dpi=160)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
`]]],
  ["da-mpl-pie","饼图与环形图",["pie 饼图","donut 环形图","占比可视化","爆炸饼图"],["看各部分占比","做个环形进度图","突出某一小块"],["类别少才用饼图。","占比加起来必须是整体。"],"plt.pie(values, labels=labels, autopct=\"%.1f%%\") 快速出图；环形图设置 wedgeprops 宽度。类别超过 6 个改为条形图，小的部分合并为「其他」。",[[["类别少才用饼图。","占比加起来必须是整体。"],"plt.pie(values, labels=labels, autopct=\"%.1f%%\") 快速出图；环形图设置 wedgeprops 宽度。类别超过 6 个改为条形图，小的部分合并为「其他」。"],[["占比相近看不出差别。"],"饼图对微小差异不敏感，改成条形图加数值更清楚；如果一定要用饼图，把关注的那块分离出来做爆炸效果。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/pie.py","写入 16 行"]],[["scripts/pie.py","python",`import matplotlib.pyplot as plt

labels = ["华东", "华南", "华北", "其他"]
values = [38, 27, 20, 15]
fig, ax = plt.subplots(figsize=(6, 6))
ax.pie(
    values, labels=labels, autopct="%.1f%%",
    startangle=90, wedgeprops={"width": 0.4},
    explode=[0.05, 0, 0, 0],
)
ax.set_title("区域占比")
fig.tight_layout()
fig.savefig("out/pie.png", dpi=160)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
`]]],
  ["da-mpl-hist","直方图看分布",["直方图","分布图","bins 设置","密度曲线"],["看用户消费金额分布","一组数据是否正态","直方图分几组"],["bins 影响结论。","配 KDE 看形状。"],"plt.hist(data, bins=30) 看分布；bins 太小会粗糙、太大会噪声明显，可用经验规则估算；叠加 KDE 曲线更易看偏态和峰度。",[[["bins 影响结论。","配 KDE 看形状。"],"plt.hist(data, bins=30) 看分布；bins 太小会粗糙、太大会噪声明显，可用经验规则估算；叠加 KDE 曲线更易看偏态和峰度。"],[["有明显的异常大值。"],"极值会把横轴拉得很长，先截断或用对数坐标，并在标题注明截断范围；同时报告极值数量而不是直接删除。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/hist.py","写入 18 行"]],[["scripts/hist.py","python",`import matplotlib.pyplot as plt
import numpy as np

rng = np.random.default_rng(0)
data = rng.gamma(2, 2, size=5000)

fig, ax = plt.subplots(figsize=(8, 4))
ax.hist(data, bins=40, density=True, alpha=0.6, color="#48c")
ax.set_title("消费金额分布")
fig.tight_layout()
fig.savefig("out/hist.png", dpi=160)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-mpl-box","箱线图找离群",["箱线图","离群点可视化","四分位","小提琴图"],["看各组数据离散程度","标记异常值","比较多个群体分布"],["箱线图看四分位和离群。","样本少时慎用。"],"用 boxplot 展示中位数、四分位和离群点；分组多时按中位数排序。离群点是否剔除要结合业务，别机械地按 1.5IQR 删数据。",[[["箱线图看四分位和离群。","样本少时慎用。"],"用 boxplot 展示中位数、四分位和离群点；分组多时按中位数排序。离群点是否剔除要结合业务，别机械地按 1.5IQR 删数据。"],[["想看分布形状不只是概括值。"],"叠加小提琴图或蜂群图，能同时看到密度和个体；纯箱线图会掩盖双峰这类重要形态。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/box.py","写入 18 行"]],[["scripts/box.py","python",`import matplotlib.pyplot as plt
import pandas as pd

df = pd.read_csv("data/store.csv")
groups = [g["amount"].values for _, g in df.groupby("region")]
labels = [k for k, _ in df.groupby("region")]

fig, ax = plt.subplots(figsize=(8, 4))
ax.boxplot(groups, labels=labels)
ax.set_title("各区域营业额分布")
fig.tight_layout()
fig.savefig("out/box.png", dpi=160)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
`]]],
  ["da-mpl-scatter","散点图看相关",["scatter 散点图","相关性可视化","气泡图","回归线"],["两个指标有没有关系","用点的大小表示销量","画一条趋势线"],["相关不等于因果。","点太多会糊成一片。"],"plt.scatter(x, y, s=size, alpha=0.5) 展示两个变量关系；气泡大小映射第三个维度。点密集时降低透明度或抽样，必要时叠加回归线并报告 R²。",[[["相关不等于因果。","点太多会糊成一片。"],"plt.scatter(x, y, s=size, alpha=0.5) 展示两个变量关系；气泡大小映射第三个维度。点密集时降低透明度或抽样，必要时叠加回归线并报告 R²。"],[["点太多看不出结构。"],"改用六边形分箱图（hexbin）或二维密度图；如果要强调分组差异，给不同类别配色比堆点更有效。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/scatter.py","写入 18 行"]],[["scripts/scatter.py","python",`import matplotlib.pyplot as plt
import pandas as pd

df = pd.read_csv("data/ad.csv")
fig, ax = plt.subplots(figsize=(7, 5))
ax.scatter(df["cost"], df["gmv"], s=df["orders"] / 10, alpha=0.5)
ax.set_xlabel("投放成本")
ax.set_ylabel("GMV")
ax.set_title("投放与产出关系")
fig.tight_layout()
fig.savefig("out/scatter.png", dpi=160)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-mpl-heatmap","热力图看相关性",["热力图","相关性矩阵","annot 标注","seaborn heatmap"],["一堆指标之间相关性","留存矩阵可视化","相关性矩阵怎么画"],["先看相关系数表再画图。","注意样本量。"],"df.corr(numeric_only=True) 算相关系数，再用 sns.heatmap(..., annot=True, cmap=\"coolwarm\", center=0) 渲染；数据多时聚类排序更易读。相关性只是线索，不能替代机制解释。",[[["先看相关系数表再画图。","注意样本量。"],"df.corr(numeric_only=True) 算相关系数，再用 sns.heatmap(..., annot=True, cmap=\"coolwarm\", center=0) 渲染；数据多时聚类排序更易读。相关性只是线索，不能替代机制解释。"],[["相关系数高但业务说无关。"],"检查是不是存在共同趋势或共同的分母；可以用偏相关或先去趋势再算相关，别把伪相关当发现。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/heatmap.py","写入 18 行"]],[["scripts/heatmap.py","python",`import matplotlib.pyplot as plt
import seaborn as sns
import pandas as pd

df = pd.read_csv("data/metrics.csv")
corr = df[["gmv", "uv", "ctr", "cvr", "price"]].corr()

fig, ax = plt.subplots(figsize=(7, 6))
sns.heatmap(corr, annot=True, fmt=".2f", cmap="coolwarm", center=0)
ax.set_title("指标相关性")
fig.tight_layout()
fig.savefig("out/heat.png", dpi=160)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
`]]],
  ["da-mpl-chinese","中文乱码与字体",["matplotlib 中文方块","负号显示","字体设置","SimHei"],["图上中文全是方块","负号变成小方块","mac 上中文不显示"],["不同系统字体名不同。","负号是独立的Unicode 问题。"],"在绘图前设置字体：plt.rcParams[\"font.sans-serif\"] = [\"SimHei\", \"PingFang SC\", \"Microsoft YaHei\"]，axes.unicode_minus=False 解决负号方块。字体不存在时先列出系统可用字体再选。",[[["不同系统字体名不同。","负号是独立的Unicode 问题。"],"在绘图前设置字体：plt.rcParams[\"font.sans-serif\"] = [\"SimHei\", \"PingFang SC\", \"Microsoft YaHei\"]，axes.unicode_minus=False 解决负号方块。字体不存在时先列出系统可用字体再选。"],[["服务器上没有中文字体。"],"把字体文件随项目带上并在代码里显式注册（font_manager.fontManager.addfont），比依赖系统安装更可靠，也便于容器部署。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/font_setup.py","写入 16 行"]],[["scripts/font_setup.py","python",`import matplotlib.pyplot as plt
from matplotlib import font_manager

font_manager.fontManager.addfont("fonts/SourceHanSans.ttf")
plt.rcParams["font.family"] = "Source Han Sans"
plt.rcParams["axes.unicode_minus"] = False

fig, ax = plt.subplots()
ax.plot([-1, 0, 1], [-2, 0, 2])
ax.set_title("中文标题测试")
fig.savefig("out/cn.png", dpi=160)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-mpl-seaborn","seaborn 快速成图",["seaborn 美化","默认主题","seaborn 调色板","分类图"],["图表太朴素想好看点","seaborn 和 matplotlib 区别","分类数据怎么画"],["seaborn 基于 matplotlib。","先用默认主题出结果。"],"sns.set_theme(style=\"whitegrid\") 一键统一风格；sns.barplot、boxplot、scatterplot 支持 hue 分组，减少手写循环。出图后用 matplotlib 微调标题和尺寸即可。",[[["seaborn 基于 matplotlib。","先用默认主题出结果。"],"sns.set_theme(style=\"whitegrid\") 一键统一风格；sns.barplot、boxplot、scatterplot 支持 hue 分组，减少手写循环。出图后用 matplotlib 微调标题和尺寸即可。"],[["美化后改不动细节。"],"seaborn 返回的是 Axes 对象，所有 matplotlib 方法都能继续调用；把样式封装成函数，全局复用同一套视觉规范。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/seaborn_demo.py","写入 18 行"]],[["scripts/seaborn_demo.py","python",`import seaborn as sns
import matplotlib.pyplot as plt
import pandas as pd

sns.set_theme(style="whitegrid", palette="muted")
df = pd.read_csv("data/sales.csv")

fig, ax = plt.subplots(figsize=(9, 5))
sns.barplot(data=df, x="month", y="amount", hue="region", ax=ax)
ax.set_title("分区域月度销售")
fig.tight_layout()
fig.savefig("out/seaborn.png", dpi=160)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
`]]],
  ["da-mpl-subplot","多子图布局",["多子图","subplot 布局","共享坐标轴","图表网格"],["一张报告放多张图","子图共享 x 轴","网格排布怎么调"],["用 fig.subplots 更直观。","共享轴能减少误读。"],"fig, axes = plt.subplots(2, 2, figsize=(12, 8), sharex=True) 一次建好子图网格；axes 是数组，按行列取用。用 tight_layout 或 constrained_layout 自动留白，避免标签重叠。",[[["用 fig.subplots 更直观。","共享轴能减少误读。"],"fig, axes = plt.subplots(2, 2, figsize=(12, 8), sharex=True) 一次建好子图网格；axes 是数组，按行列取用。用 tight_layout 或 constrained_layout 自动留白，避免标签重叠。"],[["子图太多显得拥挤。"],"控制在四个以内，其余拆成多页；把最重要的结论图放大，辅助图缩小，别让每张图都平均用力。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/subplot.py","写入 18 行"]],[["scripts/subplot.py","python",`import matplotlib.pyplot as plt
import pandas as pd

df = pd.read_csv("data/multi.csv")
fig, axes = plt.subplots(2, 2, figsize=(11, 7), sharex=True)
for ax, col in zip(axes.flat, ["a", "b", "c", "d"]):
    ax.plot(df["dt"], df[col])
    ax.set_title(col)
fig.suptitle("四项指标总览")
fig.tight_layout()
fig.savefig("out/grid.png", dpi=160)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-mpl-style","配色与图表风格",["图表统一配色","图表风格","ggplot 风格","统一视觉"],["图表配色太丑","想统一汇报风格","打印黑白还看得清吗"],["配色服务可读性。","考虑色盲友好。"],"选一套主色加中性灰的有限调色板，用 set_palette 固定下来；避开红绿同时使用，改用蓝橙等色盲友好组合。打印场景确保黑白下仍能区分（用线型或纹理辅助）。",[[["配色服务可读性。","考虑色盲友好。"],"选一套主色加中性灰的有限调色板，用 set_palette 固定下来；避开红绿同时使用，改用蓝橙等色盲友好组合。打印场景确保黑白下仍能区分（用线型或纹理辅助）。"],[["品牌色太亮不适合图表。"],"把品牌色用在标题和重点标注上，数据系列用降饱和版本；既统一形象又不牺牲可读性。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/style.py","写入 16 行"]],[["scripts/style.py","python",`import seaborn as sns
import matplotlib.pyplot as plt

PALETTE = ["#2f6f9f", "#e08a3c", "#8a8a8a", "#4c9f70"]
sns.set_theme(style="ticks", palette=PALETTE, font_scale=1.1)
plt.rcParams["axes.spines.top"] = False
plt.rcParams["axes.spines.right"] = False

fig, ax = plt.subplots(figsize=(8, 4))
ax.plot([1, 2, 3], [3, 1, 2])
ax.set_title("统一风格示例")
fig.tight_layout()
fig.savefig("out/style.png", dpi=160)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
`]]],
  ["da-mpl-annotation","图表标注与注释",["图表标注","箭头注释","高亮某点","文本说明"],["标出异常那天","给关键点加说明","图中写结论"],["注释要少而准。","别盖住数据。"],"用 ax.annotate(\"文字\", xy=(x,y), xytext=..., arrowprops=...) 指向关键点；高亮区间用 axvspan。注释放在数据稀疏的一侧，控制数量，确保打印缩小时仍可读。",[[["注释要少而准。","别盖住数据。"],"用 ax.annotate(\"文字\", xy=(x,y), xytext=..., arrowprops=...) 指向关键点；高亮区间用 axvspan。注释放在数据稀疏的一侧，控制数量，确保打印缩小时仍可读。"],[["想自动生成注释。"],"把「最大、最小、首个下降点」等规则写成函数批量标注，注释文案里带数字，减少人工挑选带来的偏差。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/annotate.py","写入 18 行"]],[["scripts/annotate.py","python",`import matplotlib.pyplot as plt
import pandas as pd

df = pd.read_csv("data/sales.csv", parse_dates=["dt"])
peak = df.loc[df["amount"].idxmax()]

fig, ax = plt.subplots(figsize=(9, 4))
ax.plot(df["dt"], df["amount"])
ax.axvspan(df["dt"].iloc[10], df["dt"].iloc[12], alpha=0.2, color="red")
ax.annotate("大促峰值", xy=(peak["dt"], peak["amount"]),
            xytext=(-60, 30), textcoords="offset points",
            arrowprops={"arrowstyle": "->"})
fig.tight_layout()
fig.savefig("out/annotated.png", dpi=160)
# 参数说明：输入路径可按实际环境调整
`]]],
  ["da-mpl-export","导出高清图",["保存高清图","dpi 设置","svg 导出","图片模糊"],["图放进 PPT 就糊","需要印刷级清晰度","矢量图怎么存"],["dpi 决定位图清晰度。","矢量格式适合缩放。"],"fig.savefig(\"out.png\", dpi=200) 提高位图分辨率；需要无限缩放就存 SVG 或 PDF（vector 格式）。PPT 里建议同时提供 png 和 svg，字号不小于 10 磅以免投影看不清。",[[["dpi 决定位图清晰度。","矢量格式适合缩放。"],"fig.savefig(\"out.png\", dpi=200) 提高位图分辨率；需要无限缩放就存 SVG 或 PDF（vector 格式）。PPT 里建议同时提供 png 和 svg，字号不小于 10 磅以免投影看不清。"],[["图片文件太大。"],"dpi 从 200 提到 300 体积增长明显，可按用途分级：屏幕展示 150 足够，印刷再上 300；多余白边用 bbox_inches=\"tight\" 裁掉。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/export_fig.py","写入 14 行"]],[["scripts/export_fig.py","python",`import matplotlib.pyplot as plt

fig, ax = plt.subplots(figsize=(8, 4))
ax.bar(["A", "B", "C"], [3, 7, 5])
fig.tight_layout()
fig.savefig("out/figure.png", dpi=200, bbox_inches="tight")
fig.savefig("out/figure.svg", bbox_inches="tight")
print("saved")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-echart-line","ECharts 折线图",["echarts 折线","前端趋势图","平滑曲线","面积折线"],["用 echarts 画趋势","折线想加渐变面积","x 轴标签太挤"],["option 结构固定。","数据量大先降采样。"],"ECharts 折线核心是 xAxis + yAxis + series(type=line)；smooth=true 平滑，areaStyle 加面积，数据点多时开启 dataZoom 或抽样，避免上万点卡死浏览器。",[[["option 结构固定。","数据量大先降采样。"],"ECharts 折线核心是 xAxis + yAxis + series(type=line)；smooth=true 平滑，areaStyle 加面积，数据点多时开启 dataZoom 或抽样，避免上万点卡死浏览器。"],[["想让鼠标悬停看数值。"],"tooltip.trigger=\"axis\" 统一显示该时刻所有系列；formatter 里加单位与千分位，别让原始浮点数直接糊在图上。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","web/trend.html","写入 36 行"]],[["web/trend.html","html",`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><script src="https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js"></script></head>
<body>
<div id="chart" style="width:900px;height:420px"></div>
<script>
  const chart = echarts.init(document.getElementById("chart"));
  const days = ["01", "02", "03", "04", "05", "06", "07"];
  chart.setOption({
    tooltip: { trigger: "axis" },
    xAxis: { type: "category", data: days },
    yAxis: { type: "value" },
    series: [{ type: "line", smooth: true, areaStyle: {}, data: [12, 18, 15, 22, 19, 26, 30] }]
  });
</script>
</body>
</html>
`]]],
  ["da-echart-stack-bar","ECharts 堆叠柱状图",["echarts 堆叠柱","堆积柱状图","分类对比"],["各类目销售额堆叠","想看构成随时间变化","柱子按总量排序"],["堆叠要看构成，别比绝对值。","类目多时分层。"],"series 里每个类目一条 bar，stack=\"total\" 自动堆叠；配合 legend 点击可隐藏某类。类目超过 8 个考虑改成分面或用颜色分组，堆太多看不清。",[[["堆叠要看构成，别比绝对值。","类目多时分层。"],"series 里每个类目一条 bar，stack=\"total\" 自动堆叠；配合 legend 点击可隐藏某类。类目超过 8 个考虑改成分面或用颜色分组，堆太多看不清。"],[["想让每段显示数值。"],"label.show=true 但只在段高足够时显示，否则会重叠；可以在 tooltip 的 formatter 里输出各类目占比，比全标在图上更清楚。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","web/stack.html","写入 30 行"]],[["web/stack.html","html",`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><script src="https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js"></script></head>
<body>
<div id="chart" style="width:800px;height:400px"></div>
<script>
  const chart = echarts.init(document.getElementById("chart"));
  const months = ["1月", "2月", "3月", "4月"];
  const series = ["线上", "线下", "分销"].map((name) => ({
    name, type: "bar", stack: "total",
    data: months.map(() => Math.round(Math.random() * 40)),
  }));
  chart.setOption({ tooltip: { trigger: "axis" }, xAxis: { type: "category", data: months }, yAxis: {}, series });
</script>
</body>
</html>
`]]],
  ["da-echart-map","ECharts 地图热力",["echarts 地图","省份分布图","区域热度"],["各省销量上地图","看区域分布差异","地图按数值着色"],["需要注册地图数据。","注意区划名称一致。"],"用 echarts.registerMap 加载 GeoJSON 后，series(type=map) 的 map 指向该名字，visualMap 把数值映射成颜色；地区名必须与 GeoJSON 里的名称完全一致，否则不上色。",[[["需要注册地图数据。","注意区划名称一致。"],"用 echarts.registerMap 加载 GeoJSON 后，series(type=map) 的 map 指向该名字，visualMap 把数值映射成颜色；地区名必须与 GeoJSON 里的名称完全一致，否则不上色。"],[["本地离线环境加载不了地图。"],"把 GeoJSON 文件下载到项目里本地 require，避免依赖 CDN；地图边界变更时更新数据源并注明版本。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","web/map.html","写入 32 行"]],[["web/map.html","html",`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><script src="https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js"></script></head>
<body>
<div id="chart" style="width:800px;height:600px"></div>
<script>
  fetch("data/china.json").then((r) => r.json()).then((geo) => {
    echarts.registerMap("china", geo);
    const chart = echarts.init(document.getElementById("chart"));
    chart.setOption({
      visualMap: { min: 0, max: 100, left: 10, bottom: 10 },
      series: [{ type: "map", map: "china", data: [
        { name: "北京", value: 88 }, { name: "上海", value: 76 }, { name: "广东", value: 65 }
      ] }]
    });
  });
</script>
</body>
</html>
`]]],
  ["da-echart-gauge","ECharts 仪表盘",["echarts 仪表","进度仪表","目标完成率"],["做一个完成率仪表","大屏上的圆形进度","仪表盘颜色分档"],["适合单一指标。","别拿仪表盘比较多个对象。"],"series(type=gauge) 设置 min/max 与 detail 格式化；用 axisLine.lineStyle.color 分段上色表示达标区间。仪表盘只承载一个核心数，多个指标改用卡片列表。",[[["适合单一指标。","别拿仪表盘比较多个对象。"],"series(type=gauge) 设置 min/max 与 detail 格式化；用 axisLine.lineStyle.color 分段上色表示达标区间。仪表盘只承载一个核心数，多个指标改用卡片列表。"],[["数值超出量程。"],"先 clamp 到 max，并在标题旁标注实际值；否则指针停在末端，读者会以为数据正好等于上限。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","web/gauge.html","写入 30 行"]],[["web/gauge.html","html",`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><script src="https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js"></script></head>
<body>
<div id="chart" style="width:500px;height:380px"></div>
<script>
  const chart = echarts.init(document.getElementById("chart"));
  chart.setOption({
    series: [{
      type: "gauge", min: 0, max: 100,
      progress: { show: true },
      axisLine: { lineStyle: { color: [[0.6, "#e05c5c"], [0.85, "#e0a45c"], [1, "#4c9f70"]] } },
      detail: { formatter: "{value}%" },
      data: [{ value: 72, name: "目标完成率" }]
    }]
  });
</script>
</body>
</html>
`]]],
  ["da-echart-wordcloud","ECharts 词云",["echarts 词云","关键词词云","文本高频词"],["评论做成词云","提取高频关键词","词云形状怎么换"],["先分词再统计。","停用词影响很大。"],"用 echarts-wordcloud 扩展，series(type=wordCloud) 传入词与权重；中文先分词并去停用词，形状可用 maskImage 自定义。词太多时只保留 Top N，其余合并为其他。",[[["先分词再统计。","停用词影响很大。"],"用 echarts-wordcloud 扩展，series(type=wordCloud) 传入词与权重；中文先分词并去停用词，形状可用 maskImage 自定义。词太多时只保留 Top N，其余合并为其他。"],[["长词被裁掉。"],"调整 gridSize 与 sizeRange 控制字号间距，必要时把长词拆短或旋转角度设为 0；导出时提高分辨率避免边缘模糊。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","web/wordcloud.html","写入 30 行"]],[["web/wordcloud.html","html",`<!DOCTYPE html>
<html>
<head><meta charset="utf-8">
<script src="https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/echarts-wordcloud@2/dist/echarts-wordcloud.min.js"></script>
</head>
<body>
<div id="chart" style="width:800px;height:500px"></div>
<script>
  const chart = echarts.init(document.getElementById("chart"));
  const words = [["物流", 90], ["质量", 70], ["客服", 55], ["价格", 48], ["包装", 30]];
  chart.setOption({ series: [{ type: "wordCloud", shape: "circle", gridSize: 8, sizeRange: [14, 46], data: words }] });
</script>
</body>
</html>
`]]],
  ["da-echart-funnel","ECharts 转化漏斗",["转化漏斗","echarts 漏斗","下单转化步骤"],["看每一步流失多少","做转化率漏斗","各环节人数递减"],["保证步骤顺序和口径一致。","相邻两层才可算转化。"],"series(type=funnel) 按顺序传各环节人数，sort=\"descending\" 或 \"none\"；label 显示占比。层级名要保持与业务动作一一对应，避免口径跳跃导致转化率失真。",[[["保证步骤顺序和口径一致。","相邻两层才可算转化。"],"series(type=funnel) 按顺序传各环节人数，sort=\"descending\" 或 \"none\"；label 显示占比。层级名要保持与业务动作一一对应，避免口径跳跃导致转化率失真。"],[["第一步不是全站流量。"],"在标题和注释里写清起点定义，比如「详情页 UV」而不是含糊的「用户」；不同渠道起点不同时分开画，别混在一张图里。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","web/funnel.html","写入 28 行"]],[["web/funnel.html","html",`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><script src="https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js"></script></head>
<body>
<div id="chart" style="width:700px;height:420px"></div>
<script>
  const chart = echarts.init(document.getElementById("chart"));
  chart.setOption({
    tooltip: { trigger: "item", formatter: "{b}: {c}" },
    series: [{
      type: "funnel", sort: "none", gap: 2,
      label: { show: true, position: "inside", formatter: "{b} {c}" },
      data: [
        { value: 10000, name: "详情页" }, { value: 4200, name: "加购" },
        { value: 1800, name: "下单" }, { value: 1500, name: "支付" }
      ]
    }]
  });
</script>
</body>
</html>
`]]],
  ["da-echart-sankey","ECharts 桑基图",["桑基图","流向关系图","用户路径流转"],["看用户在不同页面间流转","资金流向可视化","转化路径分支"],["节点名不能重复。","值决定线宽。"],"series(type=sankey) 需要 nodes 和 links 两份数据，links 的 value 决定流量宽度；先聚合路径再画，几万条原始日志直接转会卡。",[[["节点名不能重复。","值决定线宽。"],"series(type=sankey) 需要 nodes 和 links 两份数据，links 的 value 决定流量宽度；先聚合路径再画，几万条原始日志直接转会卡。"],[["节点太多看不清主路。"],"只保留流量占比前若干的路径，长尾合并为「其他」；再按层级排序节点，减少交叉让主流向一眼可见。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","web/sankey.html","写入 30 行"]],[["web/sankey.html","html",`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><script src="https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js"></script></head>
<body>
<div id="chart" style="width:800px;height:460px"></div>
<script>
  const chart = echarts.init(document.getElementById("chart"));
  chart.setOption({
    series: [{
      type: "sankey",
      data: [{ name: "首页" }, { name: "搜索" }, { name: "详情" }, { name: "下单" }],
      links: [
        { source: "首页", target: "搜索", value: 40 },
        { source: "首页", target: "详情", value: 25 },
        { source: "搜索", target: "详情", value: 30 },
        { source: "详情", target: "下单", value: 20 }
      ]
    }]
  });
</script>
</body>
</html>
`]]],
  ["da-echart-tooltip","ECharts 提示框定制",["echarts tooltip","自定义提示框","悬停显示明细"],["悬停要显示完整信息","tooltip 默认太简陋","提示框加单位和小计"],["formatter 是主要扩展点。","大数据量下关闭逐点触发。"],"tooltip.formatter 支持函数，返回 HTML 字符串，可输出单位、占比和排名；触发方式用 trigger=\"axis\" 便于横向对比。点数量大时设 showContent 节流或关闭动画。",[[["formatter 是主要扩展点。","大数据量下关闭逐点触发。"],"tooltip.formatter 支持函数，返回 HTML 字符串，可输出单位、占比和排名；触发方式用 trigger=\"axis\" 便于横向对比。点数量大时设 showContent 节流或关闭动画。"],[["formatter 拿不到全局样式。"],"把需要的字段预先拼进数据项（例如 extra 字段），formatter 里直接读取，避免在回调里做复杂计算影响渲染性能。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","web/tooltip.html","写入 26 行"]],[["web/tooltip.html","html",`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><script src="https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js"></script></head>
<body>
<div id="chart" style="width:800px;height:400px"></div>
<script>
  const chart = echarts.init(document.getElementById("chart"));
  chart.setOption({
    tooltip: {
      trigger: "axis",
      formatter: (params) => params.map((p) =>
        p.marker + " " + p.seriesName + "：" + p.value.toLocaleString() + " 元"
      ).join("<br/>")
    },
    xAxis: { type: "category", data: ["周一", "周二", "周三"] },
    yAxis: {},
    series: [{ name: "销售额", type: "bar", data: [12000, 15400, 13200] }]
  });
</script>
</body>
</html>
`]]],
  ["da-echart-datazoom","ECharts 区域缩放",["echarts dataZoom","图表缩放","拖动看局部"],["数据太多想放大某段","折线太密看不清","加上下拉选择区间"],["dataZoom 有滑块和内置两种。","配合起点终点百分比。"],"option.dataZoom 数组可同时配置 slider（滑块）与 inside（滚轮/拖拽）；xAxisIndex 关联具体坐标轴，startValue/endValue 设定初始可视范围，常用于长时间序列。",[[["dataZoom 有滑块和内置两种。","配合起点终点百分比。"],"option.dataZoom 数组可同时配置 slider（滑块）与 inside（滚轮/拖拽）；xAxisIndex 关联具体坐标轴，startValue/endValue 设定初始可视范围，常用于长时间序列。"],[["缩放后 y 轴没跟着变。"],"需要开启 yAxis 的 scale=true 让纵轴自适应可见区间，否则只放大横轴会让波动显得被压平。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","web/datazoom.html","写入 26 行"]],[["web/datazoom.html","html",`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><script src="https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js"></script></head>
<body>
<div id="chart" style="width:900px;height:400px"></div>
<script>
  const chart = echarts.init(document.getElementById("chart"));
  const values = Array.from({ length: 200 }, () => Math.round(Math.random() * 100));
  chart.setOption({
    dataZoom: [{ type: "slider" }, { type: "inside" }],
    xAxis: { type: "category", data: values.map((_, i) => String(i)) },
    yAxis: { scale: true },
    series: [{ type: "line", data: values }]
  });
</script>
</body>
</html>
`]]],
  ["da-pyecharts","pyecharts 出图",["pyecharts","python 生成 echarts","代码画交互图"],["想在 python 里画 echarts","把报表图嵌进 notebook","导出可交互 html"],["pyecharts 生成的是 option。","数据用 python 准备。"],"from pyecharts.charts import Line 等构造器链式调用 .add_xaxis().add_yaxis().set_global_opts()，最后 render(\"out.html\")；notebook 里用 render_notebook()。数据仍由 pandas 准备，图表逻辑更简洁。",[[["pyecharts 生成的是 option。","数据用 python 准备。"],"from pyecharts.charts import Line 等构造器链式调用 .add_xaxis().add_yaxis().set_global_opts()，最后 render(\"out.html\")；notebook 里用 render_notebook()。数据仍由 pandas 准备，图表逻辑更简洁。"],[["公司网络打不开在线资源。"],"render 生成的 html 引用了 CDN，离线场景用 js_host 参数指向本地 echarts.min.js，随交付一起提供。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/pyecharts_demo.py","写入 24 行"]],[["scripts/pyecharts_demo.py","python",`from pyecharts.charts import Line
from pyecharts import options as opts
import pandas as pd

df = pd.read_csv("data/sales.csv")
line = (
    Line()
    .add_xaxis(df["month"].tolist())
    .add_yaxis("GMV", df["gmv"].tolist(), is_smooth=True)
    .set_global_opts(title_opts=opts.TitleOpts(title="月度 GMV"))
)
line.render("out/month_gmv.html")
print("ok")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
`]]],
  ["da-echart-theme","ECharts 主题与暗色",["echarts 主题","暗色图表","图表换肤"],["大屏要深色风格","统一所有图表主题","echarts 内置主题"],["主题在 init 时指定。","暗色要同步改文字色。"],"echarts.init(dom, \"dark\") 使用内置暗色主题，也可注册自定义主题 JSON；背景色、文字颜色与分割线要一并在主题里改，否则暗底配深灰字看不清。",[[["主题在 init 时指定。","暗色要同步改文字色。"],"echarts.init(dom, \"dark\") 使用内置暗色主题，也可注册自定义主题 JSON；背景色、文字颜色与分割线要一并在主题里改，否则暗底配深灰字看不清。"],[["同一个页面混着明暗风格。"],"抽取公共主题配置或统一 init 的主题名，图表间距、网格线和 tooltip 背景也纳入规范；打印场景另配一套浅色主题。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","web/theme.html","写入 24 行"]],[["web/theme.html","html",`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><script src="https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js"></script></head>
<body>
<div id="chart" style="width:800px;height:420px"></div>
<script>
  const chart = echarts.init(document.getElementById("chart"), "dark");
  chart.setOption({
    title: { text: "夜间模式销量", textStyle: { color: "#eee" } },
    xAxis: { type: "category", data: ["周一", "周二", "周三"] },
    yAxis: {},
    series: [{ type: "bar", data: [12, 20, 15], itemStyle: { color: "#4cc" } }]
  });
</script>
</body>
</html>
`]]],
  ["da-ab-design","A/B 实验设计",["实验设计","对照组设置","ab 测试怎么分","流量切分"],["想验证新按钮有没有用","两个版本怎么对比","对照组要怎么选"],["先明确要改变的行为。","单位是用户而不是请求。"],"先写清假设：改什么、影响哪个指标、预期方向；再把用户（而非请求）随机分到对照/实验组，保证同一用户始终落在一组。实验前确定主指标和护栏指标，避免事后挑结果。",[[["先明确要改变的行为。","单位是用户而不是请求。"],"先写清假设：改什么、影响哪个指标、预期方向；再把用户（而非请求）随机分到对照/实验组，保证同一用户始终落在一组。实验前确定主指标和护栏指标，避免事后挑结果。"],[["改动涉及多个页面。"],"按功能整体分组而不是按页面拆分，否则两组都吃到部分效果会互相稀释；跨端生效时以账号为分桶单位，防止体验跳变。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/experiment_plan.md","写入 24 行"]],[["docs/experiment_plan.md","markdown",`# 实验方案：结算页按钮文案

背景：当前「立即支付」点击率低于同类页面均值。
假设：改为「确认并支付」可提升点击率，不影响支付失败率。
分桶：按 user_id 哈希取模，对照 50% / 实验 50%。
主指标：结算页支付点击 UV 转化率。
护栏指标：支付失败率、客诉量、退款率。
周期：完整覆盖 2 个自然周，避开大促。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
> 注意：运行前确认权限与依赖已就绪。
> 相关指标定义见 docs/metrics_dict.md。
> 数据来源以附件中的明细表为准。
`]]],
  ["da-ab-sample-size","样本量估算",["样本量计算","实验跑多久","最小可检测效应","mde"],["我该收集多少样本","实验要跑几周","多小的差异才有意义"],["先定可接受的最小提升。","方差越大需要的样本越多。"],"用基线转化率和最小可检测效应（MDE）代入功效公式，算出每组所需样本量，再除以日均流量得到天数。MDE 定得越小实验越长，业务上通常取「值得为之改版」的提升幅度。",[[["先定可接受的最小提升。","方差越大需要的样本越多。"],"用基线转化率和最小可检测效应（MDE）代入功效公式，算出每组所需样本量，再除以日均流量得到天数。MDE 定得越小实验越长，业务上通常取「值得为之改版」的提升幅度。"],[["每天流量波动大。"],"按最悲观日流量估算时长，并在计算里使用合并方差而非理想正态近似；周期要覆盖完整周内效应，别只跑工作日。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/sample_size.py","写入 24 行"]],[["scripts/sample_size.py","python",`from math import sqrt

p1 = 0.12          # 基线转化率
mde = 0.01         # 最小可检测绝对提升
alpha, power = 0.05, 0.8
z_a, z_b = 1.96, 0.84
p2 = p1 + mde
p_bar = (p1 + p2) / 2
n = 2 * p_bar * (1 - p_bar) * (z_a + z_b) ** 2 / (p2 - p1) ** 2
print("每组样本:", int(n))
daily = 4000
print("约需天数:", int(n * 2 / daily))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
`]]],
  ["da-ab-significance","显著性判断流程",["显著性检验","p 值怎么看","z 检验比例","结果是否可信"],["两组差异是不是显著","p 值小于 0.05 就行吗","比例差异怎么检验"],["先看样本量和口径。","显著不等于重要。"],"比例类指标用 z 检验，连续型用 t 检验或非参数方法；报告 p 值的同时给出效应量和置信区间。注意样本不独立、重复进入实验时会低估方差，需要先做去重。",[[["先看样本量和口径。","显著不等于重要。"],"比例类指标用 z 检验，连续型用 t 检验或非参数方法；报告 p 值的同时给出效应量和置信区间。注意样本不独立、重复进入实验时会低估方差，需要先做去重。"],[["方差差异很大。"],"改用 Welch t 检验或不假定等方差的实现；比例极低时正态近似失效，改用精确检验或 bootstrap。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/ab_test.py","写入 28 行"]],[["scripts/ab_test.py","python",`import numpy as np
from math import sqrt

a = np.array([120, 980])   # 对照 转化/总数
b = np.array([150, 985])
p_pool = (a[0] + b[0]) / (a[1] + b[1])
se = sqrt(p_pool * (1 - p_pool) * (1 / a[1] + 1 / b[1]))
z = (b[0] / b[1] - a[0] / a[1]) / se
print("z =", round(z, 3))
print("提升:", round((b[0] / b[1] / (a[0] / a[1]) - 1) * 100, 2), "%")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-ab-pvalue","P 值正确解读",["p 值含义","p 值误区","统计显著不等于业务显著","显著性阈值"],["p 值是原假设概率吗","p=0.06 能说没差别吗","显著了就能上线吗"],["p 值是条件概率。","报告效果大小。"],"p 值是在原假设成立时观察到当前结果的概率，不是原假设成立的概率。阈值 0.05 只是惯例，应结合 MDE 和实际收益判断；p 略大于阈值时应延长实验而不是换个说法。",[[["p 值是条件概率。","报告效果大小。"],"p 值是在原假设成立时观察到当前结果的概率，不是原假设成立的概率。阈值 0.05 只是惯例，应结合 MDE 和实际收益判断；p 略大于阈值时应延长实验而不是换个说法。"],[["领导只看 p 值。"],"同时呈现效应量、置信区间和业务收益估算：p=0.04 但提升 0.02% 往往不值得改造，而 p=0.06 提升 8% 可能更值得关注。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/pvalue_note.md","写入 18 行"]],[["docs/pvalue_note.md","markdown",`# 如何向业务解释 p 值

- p 值 = 假设无差异时，出现当前数据的概率。
- p 小只说明差异不像噪声，不说明差异有业务价值。
- 结论格式：提升 X%（95% CI: a%~b%），p=0.0x。
- 当 p 在 0.05 附近，延长实验或增大样本，不要反复看数据下结论。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
> 注意：运行前确认权限与依赖已就绪。
> 相关指标定义见 docs/metrics_dict.md。
> 数据来源以附件中的明细表为准。
> 如发现异常波动，请先核对上游更新时间。
> 本文档仅用于内部讨论，请勿外传。
`]]],
  ["da-ab-ci","置信区间解读",["置信区间","效果波动范围","95 区间怎么报","区间跨过零"],["提升的误差范围","区间包含 0 怎么办","怎么汇报不确定性"],["区间反映估计精度。","别只报点估计。"],"对每个指标给出 95% 置信区间；区间不包含 0（或 1，比率尺度）才对应显著。汇报时写清区间范围，让读者看到最坏情况下的收益，避免只强调中值。",[[["区间反映估计精度。","别只报点估计。"],"对每个指标给出 95% 置信区间；区间不包含 0（或 1，比率尺度）才对应显著。汇报时写清区间范围，让读者看到最坏情况下的收益，避免只强调中值。"],[["区间太宽没有说服力。"],"继续积累样本或缩小指标方差（如用 CUPED 做方差削减）；如果区间宽到横跨盈亏平衡点，结论只能判为「尚不确定」。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/ci_cuped.py","写入 26 行"]],[["scripts/cuped.py","python",`import numpy as np

ctrl = np.random.default_rng(1).normal(100, 20, 2000)
exp = np.random.default_rng(2).normal(104, 20, 2000)
diff = exp.mean() - ctrl.mean()
se = np.sqrt(exp.var(ddof=1) / len(exp) + ctrl.var(ddof=1) / len(ctrl))
lo, hi = diff - 1.96 * se, diff + 1.96 * se
print(f"差值 {diff:.2f}，95% CI [{lo:.2f}, {hi:.2f}]")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-ab-aa","AA 实验校准",["aa 实验","分流验证","实验平台自检","无差异为什么有差"],["新平台要先跑什么","两组完全一样却有差异","分流是否真的随机"],["先验证度量系统。","AA 用来估噪声。"],"上线新实验前先跑 AA：两组都不改，观察指标是否出现本不该有的差异；若差异显著，说明分流、埋点或口径有问题。AA 还能给出基线方差，用于后续样本量估算。",[[["先验证度量系统。","AA 用来估噪声。"],"上线新实验前先跑 AA：两组都不改，观察指标是否出现本不该有的差异；若差异显著，说明分流、埋点或口径有问题。AA 还能给出基线方差，用于后续样本量估算。"],[["AA 也有小幅差异。"],"只要落在预期噪声范围内即可；若系统性偏向某一组，优先排查分桶哈希、缓存策略和埋点上报时延。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/aa_check.py","写入 24 行"]],[["scripts/aa_check.py","python",`import pandas as pd

df = pd.read_csv("data/aa_log.csv")
g = df.groupby("bucket")["metric"].agg(["mean", "std", "count"])
print(g)
m1, m2 = g.loc["A", "mean"], g.loc["B", "mean"]
n1, n2 = g.loc["A", "count"], g.loc["B", "count"]
se = (g.loc["A", "std"] ** 2 / n1 + g.loc["B", "std"] ** 2 / n2) ** 0.5
print("相对差:", round((m2 / m1 - 1) * 100, 3), "%")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-ab-multiplicity","多重比较校正",["多重比较","p-hacking","看了很多指标","邦弗朗尼校正"],["一次看十几个指标","挑出一个显著的","怎么避免假阳性"],["指标越多越容易撞上。","事先声明主次指标。"],"同时检验多个指标时，至少一个假阳性的概率会显著上升；预先指定唯一主指标，其余作为探索性参考。必须全看时用 Bonferroni 或 FDR 校正，并在结论里注明校正方式。",[[["指标越多越容易撞上。","事先声明主次指标。"],"同时检验多个指标时，至少一个假阳性的概率会显著上升；预先指定唯一主指标，其余作为探索性参考。必须全看时用 Bonferroni 或 FDR 校正，并在结论里注明校正方式。"],[["大家就想多看几个数。"],"把指标分层：主指标决定决策，次要指标只解释机制，护栏指标触发叫停；展示时不给未校正的 p 值下结论。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/multi_test.py","写入 20 行"]],[["scripts/multi_test.py","python",`import numpy as np

rng = np.random.default_rng(0)
ps = []
for _ in range(20):
    a = rng.normal(0, 1, 500)
    b = rng.normal(0, 1, 500)
    ps.append(abs(a.mean() - b.mean()))
print("最小差异:", round(min(ps), 4))
print("Bonferroni 阈值:", round(0.05 / len(ps), 5))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-ab-srm","分流比例检查",["srm 检查","分流不均","样本比例失配","两组人数对不上"],["两组人数差很多","实验样本比不对","是不是埋点丢了"],["先看 SRM 再看效果。","分流问题是硬伤。"],"SRM（Sample Ratio Mismatch）指实际两组比例偏离预设，用卡方检验判断；出现 SRM 时实验结论不可信，必须排查分桶逻辑、埋点丢失或定向规则。修复前不要解读提升。",[[["先看 SRM 再看效果。","分流问题是硬伤。"],"SRM（Sample Ratio Mismatch）指实际两组比例偏离预设，用卡方检验判断；出现 SRM 时实验结论不可信，必须排查分桶逻辑、埋点丢失或定向规则。修复前不要解读提升。"],[["SRM 很小但也存在。"],"即使是 0.1% 级别的系统性偏差也可能影响结论，尤其是关键指标对某类人群敏感时；记录排查过程并重新开实验。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/srm_check.py","写入 20 行"]],[["scripts/srm_check.py","python",`from scipy.stats import chisquare

observed = [5120, 4880]
expected = [5000, 5000]
chi2, p = chisquare(observed, expected)
print("chi2 =", round(chi2, 3), "p =", round(p, 4))
print("偏斜:", round((observed[0] / sum(observed) - 0.5) * 100, 2), "%")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
# 大数据量时改用 chunksize 分块读取
`]]],
  ["da-ab-simpson","辛普森悖论",["辛普森悖论","分组结论相反","整体下降局部上升","分层翻转"],["总体变差但每组都变好","聚合数据和明细对不上","为什么分组看是涨的"],["先怀疑混杂变量。","结构变化会翻转结论。"],"当各子群体的样本占比发生变化时，总体指标可能与每个子群体的趋势相反（辛普森悖论）。遇到这种矛盾，先按渠道、机型、新老客分层核对，确认是否存在结构性变化，再决定相信哪一层。",[[["先怀疑混杂变量。","结构变化会翻转结论。"],"当各子群体的样本占比发生变化时，总体指标可能与每个子群体的趋势相反（辛普森悖论）。遇到这种矛盾，先按渠道、机型、新老客分层核对，确认是否存在结构性变化，再决定相信哪一层。"],[["业务只关心总体数字。"],"两者都要报：总体反映真实大盘，分层解释原因；如果分层均正向而总体负向，多半是低质量流量占比上升，需要单独治理入口。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/simpson.py","写入 26 行"]],[["scripts/simpson.py","python",`import pandas as pd

rows = [
    ("老客", "A", 800, 700), ("老客", "B", 200, 180),
    ("新客", "A", 200, 120), ("新客", "B", 800, 400),
]
df = pd.DataFrame(rows, columns=["group", "arm", "conv", "total"])
overall = df.groupby("arm")[["conv", "total"]].sum()
print((overall["conv"] / overall["total"]).round(3))
by_group = df.groupby(["group", "arm"])[["conv", "total"]].sum()
print((by_group["conv"] / by_group["total"]).round(3))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-ab-novelty","新奇效应与长期效果",["新奇效应","实验首周虚高","效果随时间衰减","长期效果观察"],["刚上线效果很好后来掉了","只看第一周可以吗","老用户和新用户反应不同"],["首周常常被新鲜感放大。","分群看趋势。"],"新功能上线初期的高涨常来自新奇效应，会随时间回落。观察至少两周并按入组时间分 cohort 看曲线是否平稳；同时区分新老用户，新用户更容易被界面变化影响。",[[["首周常常被新鲜感放大。","分群看趋势。"],"新功能上线初期的高涨常来自新奇效应，会随时间回落。观察至少两周并按入组时间分 cohort 看曲线是否平稳；同时区分新老用户，新用户更容易被界面变化影响。"],[["效果衰减到不划算。"],"区分「新奇消退」和「真实无效」：前者曲线快速下降后走平，后者从未起量。前者可保留并调整期望，后者应考虑下线。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/novelty.py","写入 26 行"]],[["scripts/novelty.py","python",`import pandas as pd

df = pd.read_csv("data/ab_daily.csv")
pivot = df.pivot_table(index="day", columns="arm", values="rate")
pivot["diff"] = pivot["B"] - pivot["A"]
print(pivot.round(4))
print("首周差:", round(pivot["diff"].iloc[:7].mean(), 4))
print("末周差:", round(pivot["diff"].iloc[-7:].mean(), 4))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-ab-metrics","主副指标设定",["主指标","护栏指标","决策指标唯一","指标口径"],["一次实验该看什么","除了转化还要防什么","指标口径谁来定"],["主指标唯一。","护栏指标先行。"],"一份实验计划只设一个主指标用于决策，配合 2~3 个护栏指标防止副作用。所有指标的口径（分子分母、去重、时间窗）在实验开始前冻结并文档化，避免事后调整。",[[["主指标唯一。","护栏指标先行。"],"一份实验计划只设一个主指标用于决策，配合 2~3 个护栏指标防止副作用。所有指标的口径（分子分母、去重、时间窗）在实验开始前冻结并文档化，避免事后调整。"],[["指标之间打架。"],"出现主指标涨、护栏跌时按预设规则决策：护栏跌破阈值即回滚，即使主指标好看；规则的优先级要提前和业务方对齐。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/metric_spec.md","写入 22 行"]],[["docs/metric_spec.md","markdown",`# 指标口径

主指标：下单转化率 = 下单成功 UV / 详情页 UV（同一用户当日去重）
护栏 1：支付失败率 < 1.2%
护栏 2：7 日复购率不下降超过 1pp
辅助：客单价、停留时长（仅解释，不参与决策）
窗口：用户入组后 7 天内首次下单计为成功
数据源：dwd_order_detail，T+1 更新
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
> 注意：运行前确认权限与依赖已就绪。
> 相关指标定义见 docs/metrics_dict.md。
> 数据来源以附件中的明细表为准。
`]]],
  ["da-ab-null","不显著结果怎么汇报",["实验没效果","不显著结论","零结果价值","实验失败怎么说"],["做了两周没差异","要不要继续加流量","没效果怎么写报告"],["不显著也是结论。","区分「没测出来」和「没有效果」。"],"不显著时报告置信区间宽度，说明当前样本能排除多大的效应；区间窄说明效果确实小，区间宽说明证据不足。把「负结果」写成可复用的知识：排除了一个假设，节省了后续投入。",[[["不显著也是结论。","区分「没测出来」和「没有效果」。"],"不显著时报告置信区间宽度，说明当前样本能排除多大的效应；区间窄说明效果确实小，区间宽说明证据不足。把「负结果」写成可复用的知识：排除了一个假设，节省了后续投入。"],[["被质疑白做实验。"],"记录实验成本与学到的认知，列出下一步要么换更大的改动要么延长观测；组织层面的收益是减少未来错误决策，而不只是单个功能的成败。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/negative_result.md","写入 20 行"]],[["docs/negative_result.md","markdown",`# 实验结论：无显著差异

改动：列表页价格显示划线价。
结果：转化率 +0.4%（95% CI -0.6% ~ 1.4%），p=0.42。
解读：在 2 万样本下可排除超过 1.5% 的提升，该改动的价值有限。
建议：不做全量；如仍有兴趣，可改用更大差异的版本重测。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
> 注意：运行前确认权限与依赖已就绪。
> 相关指标定义见 docs/metrics_dict.md。
> 数据来源以附件中的明细表为准。
> 如发现异常波动，请先核对上游更新时间。
> 本文档仅用于内部讨论，请勿外传。
`]]],
  ["da-ab-gray","灰度放量节奏",["灰度节奏","逐步放量","实验放量","小流量验证"],["先放 5% 还是 50%","什么时候全量","出问题怎么快速关掉"],["分级放量带暂停条件。","每级都要有观察期。"],"按 1% → 5% → 20% → 50% → 100% 逐级放量，每级至少观察一个完整周期并核对护栏指标；预先定义回滚阈值和开关位置，出现异常立即关停而不是「再看看」。",[[["分级放量带暂停条件。","每级都要有观察期。"],"按 1% → 5% → 20% → 50% → 100% 逐级放量，每级至少观察一个完整周期并核对护栏指标；预先定义回滚阈值和开关位置，出现异常立即关停而不是「再看看」。"],[["业务催着全量。"],"用历史最大事故影响面反推每级最短观察时长，把回滚演练做一次给大家看；没有开关的功能不允许灰度上线。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/gray_release.md","写入 20 行"]],[["docs/gray_release.md","markdown",`# 灰度计划

1%（2 天）：验证埋点与性能，无崩溃率上升。
5%（3 天）：检查核心漏斗与护栏指标。
20%（1 周）：观察留存与复购，抽样客诉。
50%（1 周）：确认收益稳定后进入全量评审。
回滚条件：崩溃率 +0.5pp 或支付失败率 > 1.2%，一键开关生效。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
> 注意：运行前确认权限与依赖已就绪。
> 相关指标定义见 docs/metrics_dict.md。
> 数据来源以附件中的明细表为准。
> 如发现异常波动，请先核对上游更新时间。
`]]],
  ["da-ab-risk","实验风险与伦理",["实验风险","用户体验风险","实验合规","叫停机制"],["改动会影响付费吗","出事谁负责","什么情况下该停"],["风险分级。","预设熔断。"],"按影响面把实验分级：涉及价格、权限、内容的改动默认高风险，需要额外审批与更短的观察窗口。建立明确的叫停条件与值班人，并告知受影响的用户群体范围。",[[["风险分级。","预设熔断。"],"按影响面把实验分级：涉及价格、权限、内容的改动默认高风险，需要额外审批与更短的观察窗口。建立明确的叫停条件与值班人，并告知受影响的用户群体范围。"],[["担心不敢做实验。"],"从低风险区域开始试水，先在小流量验证度量系统本身可靠；有了稳定的流程和回滚能力，团队对失败的容忍度会自然提高。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/risk_matrix.md","写入 18 行"]],[["docs/risk_matrix.md","markdown",`# 风险分级

低：文案、颜色、排序微调 → 常规灰度。
中：流程顺序、推荐策略 → 加护栏指标与更长观察期。
高：价格、权益、内容可见性 → 需业务与法务双签，支持小时级回滚。
任何级别出现安全或合规问题，立即全量下线并复盘。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
> 注意：运行前确认权限与依赖已就绪。
> 相关指标定义见 docs/metrics_dict.md。
> 数据来源以附件中的明细表为准。
> 如发现异常波动，请先核对上游更新时间。
> 本文档仅用于内部讨论，请勿外传。
`]]],
  ["da-sales-funnel","销售漏斗分析",["销售漏斗","线索转化阶段","商机赢单率","各阶段耗时"],["客户从注册到签约卡在哪","销售转化几个阶段","哪个环节流失最多"],["先定义阶段口径。","按阶段看转化和时长。"],"把成交拆成线索→有效→方案→谈判→签约几个阶段，分别统计数量、转化率和停留天数；找到「量掉得最狠」和「停得最久」的环节，针对性改进而不是笼统喊提升转化。",[[["先定义阶段口径。","按阶段看转化和时长。"],"把成交拆成线索→有效→方案→谈判→签约几个阶段，分别统计数量、转化率和停留天数；找到「量掉得最狠」和「停得最久」的环节，针对性改进而不是笼统喊提升转化。"],[["不同销售团队阶段不一致。"],"先统一阶段定义再比较，或者按团队各自阶段出图但用同一套指标；跨团队对比时把人员经验结构作为解释变量。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/sales_funnel.py","写入 24 行"]],[["scripts/sales_funnel.py","python",`import pandas as pd

df = pd.read_csv("data/opps.csv", parse_dates=["enter_at"])
stage = df.groupby("stage").agg(
    count=("opp_id", "size"),
    avg_days=("days_in_stage", "mean"),
)
stage["conv"] = stage["count"] / stage["count"].shift(1)
print(stage.round(3))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-sales-region","区域销售对比与下钻",["区域销售对比","城市排名","区域下钻","地区差异"],["哪些城市卖得好","某个省为什么下滑","按区域拆分目标"],["先看整体再看离散度。","别急着归因。"],"先按区域汇总 GMV 和增速排序，再用变异系数判断差异是否异常；对异常区域逐层下钻到城市→门店→品类，配合当地活动日历判断原因。",[[["先看整体再看离散度。","别急着归因。"],"先按区域汇总 GMV 和增速排序，再用变异系数判断差异是否异常；对异常区域逐层下钻到城市→门店→品类，配合当地活动日历判断原因。"],[["区域大小差异太大。"],"同时展示规模（GMV）和效率（人均、店均），小区域增长率容易虚高；用散点图把规模和增速放在一起看更公平。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/region_drill.py","写入 22 行"]],[["scripts/region_drill.py","python",`import pandas as pd

df = pd.read_csv("data/region_sales.csv")
g = df.groupby("city").agg(gmv=("amount", "sum"), growth=("growth", "mean"))
g["scale_rank"] = g["gmv"].rank(ascending=False)
print(g.sort_values("gmv", ascending=False).head(10).round(2))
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
  ["da-sales-target","目标拆解与达成率",["目标拆解","达成率","销售配额","进度预测"],["年度目标怎么拆到月","现在达成率多少","按当前速度能完成吗"],["拆目标要留缓冲。","进度对比同期。"],"把年度目标按历史季节指数拆到月，再拆到区域和人；每周算达成率与时间进度差，若持续落后则用剩余天数反推所需日均，评估是否需要追加资源或下调目标。",[[["拆目标要留缓冲。","进度对比同期。"],"把年度目标按历史季节指数拆到月，再拆到区域和人；每周算达成率与时间进度差，若持续落后则用剩余天数反推所需日均，评估是否需要追加资源或下调目标。"],[["前期冲量后期乏力。"],"用历史节奏做基线而非线性分摊；若某月活动集中，目标也该相应上浮，并在复盘中扣除一次性因素。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/target_split.py","写入 24 行"]],[["scripts/target_split.py","python",`import pandas as pd

target = 1200.0
hist = pd.Series([0.06, 0.07, 0.08, 0.09, 0.10, 0.12,
                  0.10, 0.09, 0.09, 0.10, 0.10, 0.10])
monthly = target * hist / hist.sum()
print(monthly.round(1))
print("累计:", monthly.cumsum().round(1))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-sales-season","季节性与同环比",["季节性分析","同比环比","淡旺季规律","剔除季节因素"],["每年哪几个月是旺季","这个月比上个月好吗","今年和去年同期比怎么样"],["先看季节再谈增长。","同比消除季节干扰。"],"用至少两年历史数据计算各月季节指数，判断波动是季节性还是趋势性；汇报增速时并列同比和环比，同比反映趋势、环比反映近期动能，两者都要说明口径。",[[["先看季节再谈增长。","同比消除季节干扰。"],"用至少两年历史数据计算各月季节指数，判断波动是季节性还是趋势性；汇报增速时并列同比和环比，同比反映趋势、环比反映近期动能，两者都要说明口径。"],[["只有不到一年数据。"],"数据不足时用环比加活动标注代替季节指数，明确说明结论置信度低；不要用单月推断长期趋势。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/seasonality.py","写入 24 行"]],[["scripts/seasonality.py","python",`import pandas as pd

s = pd.Series([80, 90, 120, 110, 130, 150, 140, 135, 125, 140, 160, 190])
idx = s / s.mean()
print("季节指数:")
print(idx.round(2))
print("峰值月:", int(idx.idxmax()) + 1)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
# 大数据量时改用 chunksize 分块读取
`]]],
  ["da-ops-cohort","同期群留存分析",["同期群分析","入组留存","cohort 矩阵","留存对比"],["不同月份的用户留存差多少","新增用户质量变化","做 cohort 表"],["按入组时间分组。","留存看累计不看单日。"],"把用户按首次行为月份分组，统计每组在第 N 天/周的回访比例，做成三角矩阵；横向比同一队列的时间衰减，纵向比不同月份获客质量。",[[["按入组时间分组。","留存看累计不看单日。"],"把用户按首次行为月份分组，统计每组在第 N 天/周的回访比例，做成三角矩阵；横向比同一队列的时间衰减，纵向比不同月份获客质量。"],[["某列留存突然升高。"],"排查是不是版本更新、活动拉回或口径变更；同时检查样本量，早期队列末端的留存基数小，波动会很大。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/cohort.py","写入 26 行"]],[["scripts/cohort.py","python",`import pandas as pd

df = pd.read_csv("data/active.csv")
df["cohort"] = df["first_month"]
pivot = df.pivot_table(index="cohort", columns="month_offset",
                       values="active_user", aggfunc="nunique")
base = pivot[0]
rate = pivot.div(base, axis=0)
print((rate * 100).round(1))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-ops-repurchase","复购率与回购周期",["复购率","回购间隔","二次购买","老客复购"],["用户会不会买第二次","平均多久复购一次","新老客复购差别"],["先定义复购窗口。","按渠道拆。"],"选定窗口（如 90 天内再次下单）计算复购率，并按渠道、品类和首购金额分层；同时统计平均复购间隔，用来设计召回时机——在典型周期前触达效果最好。",[[["先定义复购窗口。","按渠道拆。"],"选定窗口（如 90 天内再次下单）计算复购率，并按渠道、品类和首购金额分层；同时统计平均复购间隔，用来设计召回时机——在典型周期前触达效果最好。"],[["渠道差异明显。"],"检查各渠道的首购商品和客单价结构，可能是商品组合导致的复购差异，而不是渠道本身质量；必要时按品类标准化后再比较。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/repurchase.py","写入 26 行"]],[["scripts/repurchase.py","python",`import pandas as pd

df = pd.read_csv("data/orders.csv", parse_dates=["dt"])
first = df.groupby("user_id")["dt"].min()
last = df.groupby("user_id")["dt"].max()
gap = (last - first).dt.days
print("复购用户占比:", round((gap > 0).mean() * 100, 2), "%")
print("平均复购间隔:", round(gap[gap > 0].mean(), 1), "天")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-ops-rfm","RFM 用户分层",["rfm 用户打分","用户价值分层","最近购买时间","消费频次金额"],["把用户分成高低价值","哪些用户快流失了","rfm 三个维度怎么算"],["分箱要有业务含义。","阈值按分位数定。"],"对最近一次消费 R、消费频次 F、消费金额 M 分别打分并组合成分层标签，如高价值、潜力、预流失；分层阈值用分位数并定期重算，不同层级配不同运营动作。",[[["分箱要有业务含义。","阈值按分位数定。"],"对最近一次消费 R、消费频次 F、消费金额 M 分别打分并组合成分层标签，如高价值、潜力、预流失；分层阈值用分位数并定期重算，不同层级配不同运营动作。"],[["分层过多难落地。"],"控制在 5~8 层，每层对应明确策略和负责人；先跑通「预流失召回」这一条链路，再扩展其他分层。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/rfm.py","写入 28 行"]],[["scripts/rfm.py","python",`import pandas as pd

df = pd.read_csv("data/orders.csv", parse_dates=["dt"])
ref = df["dt"].max()
r = ref - df.groupby("user_id")["dt"].max()
f = df.groupby("user_id").size()
m = df.groupby("user_id")["amount"].sum()
score = pd.DataFrame({"R": r.dt.days, "F": f, "M": m})
score["R_score"] = pd.qcut(score["R"], 5, labels=[5, 4, 3, 2, 1])
print(score.head())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-ops-lifecycle","用户生命周期分层",["生命周期分层","新手期用户","成熟用户","沉默用户"],["用户处于什么阶段","沉默用户怎么唤醒","不同阶段怎么运营"],["阶段由行为定义。","动态迁移。"],"按活跃度和消费状态把用户划分为新手、成长、成熟、沉默、流失等阶段，用行为规则（登录、下单、连续未活跃天数）判定；关注阶段之间的迁移率，而不是只统计存量人数。",[[["阶段由行为定义。","动态迁移。"],"按活跃度和消费状态把用户划分为新手、成长、成熟、沉默、流失等阶段，用行为规则（登录、下单、连续未活跃天数）判定；关注阶段之间的迁移率，而不是只统计存量人数。"],[["边界值附近抖动。"],"引入缓冲区：连续满足条件 N 天才迁移，避免用户在临界点反复跳变导致运营动作混乱。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/lifecycle.py","写入 24 行"]],[["scripts/lifecycle.py","python",`import pandas as pd

df = pd.read_csv("data/users.csv")
def stage(row):
    if row["days_since_last"] > 90:
        return "流失"
    if row["days_since_last"] > 30:
        return "沉默"
    if row["orders"] >= 5:
        return "成熟"
    return "新手"

df["stage"] = df.apply(stage, axis=1)
print(df["stage"].value_counts(normalize=True).round(3))
# 参数说明：输入路径可按实际环境调整
`]]],
  ["da-fin-margin","毛利与边际贡献",["毛利分析","边际贡献","变动与固定成本","亏损产品线"],["这个产品赚不赚钱","固定成本和变动成本","哪条产品线在亏"],["区分完全成本与边际。","别把总部费用摊进去。"],"先拆变动成本与固定成本，用收入减变动成本算边际贡献，判断产品自身是否值得继续；完全成本口径用于对外报表，决策时优先看边际贡献，避免固定费用分摊误导。",[[["区分完全成本与边际。","别把总部费用摊进去。"],"先拆变动成本与固定成本，用收入减变动成本算边际贡献，判断产品自身是否值得继续；完全成本口径用于对外报表，决策时优先看边际贡献，避免固定费用分摊误导。"],[["共同费用怎么分。"],"按可追溯原则分配，无法追溯的单独列为公共费用并在报告里披露分摊方式；不同分摊方法下的结论差异过大时，说明该指标不适合单独决策。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/margin.py","写入 22 行"]],[["scripts/margin.py","python",`import pandas as pd

df = pd.read_csv("data/product_cost.csv")
df["边际贡献"] = df["收入"] - df["变动成本"]
df["贡献率"] = df["边际贡献"] / df["收入"]
print(df[["product", "收入", "边际贡献", "贡献率"]].round(3))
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
  ["da-fin-cac-ltv","CAC 与 LTV",["cac 计算","ltv 估算","获客成本回收","roi 回本周期"],["获取一个客户花多少钱","一个客户值多少钱","多久能回本"],["LTV 用边际贡献不用收入。","注意留存假设。"],"CAC = 渠道投入 / 新增付费用户；LTV 用生命周期内的边际贡献折现估算，必须写明留存曲线和折现假设；用 LTV/CAC 和回本周期判断渠道是否健康。",[[["LTV 用边际贡献不用收入。","注意留存假设。"],"CAC = 渠道投入 / 新增付费用户；LTV 用生命周期内的边际贡献折现估算，必须写明留存曲线和折现假设；用 LTV/CAC 和回本周期判断渠道是否健康。"],[["新用户质量下降。"],"分渠道算 CAC 和 90 天 LTV，砍掉回本超过阈值的渠道；不要用大盘平均值掩盖渠道间巨大差异。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/ltv.py","写入 24 行"]],[["scripts/ltv.py","python",`import pandas as pd

cac = 85.0
margin_rate = 0.35
retention = [1, 0.6, 0.45, 0.36, 0.3]
arpu = 200.0
ltv = sum(r * arpu * margin_rate for r in retention)
print("LTV =", round(ltv, 1))
print("LTV/CAC =", round(ltv / cac, 2))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-fin-budget","预算执行差异分析",["预算差异","执行率","预算偏差归因","超支分析"],["这个月预算用得怎么样","哪里超支了","预算和执行差在哪"],["先分价格与用量。","别只看总额。"],"把实际与预算的差异拆成量差、价差和结构差：量差看业务规模变化，价差看单价波动，结构差看产品/渠道占比变化；报告中给出每个因素贡献的金额，便于定责。",[[["先分价格与用量。","别只看总额。"],"把实际与预算的差异拆成量差、价差和结构差：量差看业务规模变化，价差看单价波动，结构差看产品/渠道占比变化；报告中给出每个因素贡献的金额，便于定责。"],[["预算编制就不合理。"],"区分「预算失真」与「执行失控」：若干部门普遍大幅偏离，说明编制口径有问题，应调整基准而不是追责个人。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/budget_var.py","写入 24 行"]],[["scripts/budget_var.py","python",`import pandas as pd

df = pd.read_csv("data/budget.csv")
df["差异"] = df["实际"] - df["预算"]
df["执行率"] = df["实际"] / df["预算"]
print(df[["item", "预算", "实际", "差异", "执行率"]].round(2))
print("合计差异:", round(df["差异"].sum(), 1))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
# 大数据量时改用 chunksize 分块读取
`]]],
  ["da-fin-cashflow","现金流预警",["现金流预警","经营性现金","资金缺口","现金转换周期"],["账上钱还够烧多久","应收账款多久收回","现金转换周期"],["区分会计利润和现金。","看连续趋势。"],"监控经营现金流净额、应收/应付周转天数和现金转换周期，估算可用资金覆盖月数；把未来合同付款节奏纳入预测，提前识别缺口而不是等到发不出工资。",[[["区分会计利润和现金。","看连续趋势。"],"监控经营现金流净额、应收/应付周转天数和现金转换周期，估算可用资金覆盖月数；把未来合同付款节奏纳入预测，提前识别缺口而不是等到发不出工资。"],[["回款集中在季末。"],"用滚动 13 周现金预测代替单点估计，标注季节性回款节点；同时为最差情形准备授信额度。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/cash_gap.py","写入 22 行"]],[["scripts/cash_gap.py","python",`cash = 3_200_000
burn = 420_000
weeks = cash / burn
print("可支撑周数:", round(weeks, 1))
if weeks < 12:
    print("建议启动融资或压缩支出")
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
  ["da-report-kpi-board","指标看板搭建",["指标看板","一页看板","核心指标卡","可视化报表"],["给老板做个看板","把关键指标放一页","看板需要哪些内容"],["先定义读者和问题。","少即是多。"],"先确定看板的使用场景（晨会/监控/月度复盘），据此选 6~10 个关键指标；布局按「结论区—趋势区—明细区」组织，配上口径脚注和更新时间，避免好看但没人用。",[[["先定义读者和问题。","少即是多。"],"先确定看板的使用场景（晨会/监控/月度复盘），据此选 6~10 个关键指标；布局按「结论区—趋势区—明细区」组织，配上口径脚注和更新时间，避免好看但没人用。"],[["指标越加越多。"],"给每个指标指定 owner 和更新频率，季度评审一次，长期无人查看的指标下线；宁缺毋滥。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","web/dashboard.html","写入 30 行"]],[["web/dashboard.html","html",`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><script src="https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js"></script></head>
<body>
<div class="cards">
  <div class="card"><b>今日 GMV</b><span id="gmv">--</span></div>
  <div class="card"><b>订单数</b><span id="orders">--</span></div>
  <div class="card"><b>转化率</b><span id="cvr">--</span></div>
</div>
<div id="trend" style="height:320px;margin-top:12px"></div>
<script>
  const chart = echarts.init(document.getElementById("trend"));
  fetch("/api/daily").then((r) => r.json()).then((rows) => {
    chart.setOption({ xAxis: { type: "category", data: rows.map((x) => x.d) },
      yAxis: {}, series: [{ type: "line", smooth: true, data: rows.map((x) => x.v) }] });
  });
</script>
</body>
</html>
`]]],
  ["da-metric-gmv","GMV 口径界定",["gmv 口径","成交总额定义","是否含退款","下单还是支付"],["GMV 算下单还是支付","退款要不要扣","不同部门口径不一样"],["先写清分子分母。","口径变更要留痕。"],"明确 GMV 的统计时点（下单/支付/确认收货）、是否含退款和取消、是否含运费；把它写成一句话定义并附示例，跨部门共用同一版本。口径变更时保留新旧两套并行一个月。",[[["先写清分子分母。","口径变更要留痕。"],"明确 GMV 的统计时点（下单/支付/确认收货）、是否含退款和取消、是否含运费；把它写成一句话定义并附示例，跨部门共用同一版本。口径变更时保留新旧两套并行一个月。"],[["各系统数字对不上。"],"定位差异来源：埋点丢失、时区、去重规则或退款冲销方式；先对齐一个源头的原始表，再让其它报表引用同一中间层。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/gmv_spec.md","写入 20 行"]],[["docs/gmv_spec.md","markdown",`# GMV 口径 v2

统计时点：支付成功（不含待支付、取消）
退款处理：当日退款从当日 GMV 扣除
范围：含商品金额，不含运费与优惠券抵扣
去重：同一订单多次回调只计一次
数据源：dwd_pay_detail，T+1 产出
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
> 注意：运行前确认权限与依赖已就绪。
> 相关指标定义见 docs/metrics_dict.md。
> 数据来源以附件中的明细表为准。
> 如发现异常波动，请先核对上游更新时间。
`]]],
  ["da-metric-dedup","去重口径与一致性",["去重规则","去重人数口径","重复计数","跨表口径一致"],["同一用户算一次怎么算","总数和去重数差很多","两张表对不上数"],["先说粒度。","去重键要稳定。"],"任何比率指标都要写明去重键（用户、订单、设备）、去重时间窗和归属规则（按首次还是末次）；不同报表出现同指标不同值时，先对粒度再下结论。",[[["先说粒度。","去重键要稳定。"],"任何比率指标都要写明去重键（用户、订单、设备）、去重时间窗和归属规则（按首次还是末次）；不同报表出现同指标不同值时，先对粒度再下结论。"],[["用户跨设备登录。"],"有账号体系时优先按 user_id 去重，匿名流量再用设备号兜底；两种口径并列展示并注明覆盖差异。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/dedup_check.py","写入 20 行"]],[["scripts/dedup_check.py","python",`import pandas as pd

df = pd.read_csv("data/events.csv")
raw = len(df)
by_user = df.drop_duplicates(subset=["user_id", "event"])[["user_id", "event"]]
print("原始行数:", raw)
print("去重后:", len(by_user))
print("人均次数:", round(raw / df["user_id"].nunique(), 2))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-growth-driver","增长驱动分解",["增量贡献拆解","贡献度拆解","量价拆分","结构变化"],["GMV 涨是因为什么","用户数还是客单价","哪个渠道贡献最大"],["先做加法分解。","别急着下因果结论。"],"把 GMV 拆成用户数×频次×客单价，或对渠道/品类做贡献度分解，计算各因子对总增量的贡献；若要判断因果，需配合实验或至少做时间先后验证。",[[["先做加法分解。","别急着下因果结论。"],"把 GMV 拆成用户数×频次×客单价，或对渠道/品类做贡献度分解，计算各因子对总增量的贡献；若要判断因果，需配合实验或至少做时间先后验证。"],[["各因子互相影响。"],"用对数分解或顺序替换法处理交叉项，并在报告里说明方法；贡献度高不代表可操作，优先选择业务能干预的因子。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/decompose.py","写入 24 行"]],[["scripts/decompose.py","python",`import numpy as np

users0, freq0, price0 = 1000, 2.0, 50.0
users1, freq1, price1 = 1200, 2.1, 52.0
base = users0 * freq0 * price0
vol = (users1 - users0) * freq0 * price0
freq = users1 * (freq1 - freq0) * price0
price = users1 * freq1 * (price1 - price0)
print("总增量:", base and round(vol + freq + price, 1))
print("用户贡献:", round(vol / (vol + freq + price) * 100, 1), "%")
print("频次贡献:", round(freq / (vol + freq + price) * 100, 1), "%")
print("客单贡献:", round(price / (vol + freq + price) * 100, 1), "%")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
`]]],
  ["da-survey-clean","问卷数据清洗",["问卷清洗","量表反向题","无效问卷剔除","答卷时长过滤"],["回收的问卷怎么清理","答题太快的要删吗","反向题怎么处理"],["先定剔除规则再执行。","保留原始数据。"],"清洗顺序：去重→按作答时长剔除秒答→检查直线作答（所有选项相同）→处理反向题计分；每条规则都记录剔除数量与原因，原始表另存备份，便于复核。",[[["先定剔除规则再执行。","保留原始数据。"],"清洗顺序：去重→按作答时长剔除秒答→检查直线作答（所有选项相同）→处理反向题计分；每条规则都记录剔除数量与原因，原始表另存备份，便于复核。"],[["剔除比例过高。"],"超过 10% 就要警惕：可能是问卷设计问题或投放渠道异常；按渠道、设备分层看剔除率，找出真正的噪声来源。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/survey_clean.py","写入 24 行"]],[["scripts/survey_clean.py","python",`import pandas as pd

df = pd.read_csv("data/survey.csv")
n0 = len(df)
df = df[df["duration"] > 30]
std = df[[c for c in df.columns if c.startswith("Q")]].std(axis=1)
df = df[std > 0]
print("原始:", n0, "保留:", len(df), "剔除:", n0 - len(df))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-survey-reliability","信度分析",["信度分析","cronbach alpha","量表一致性","题目删除后信度"],["量表可靠吗","alpha 多少算好","哪道题拖累了信度"],["先验结构再做信度。","alpha 高不等于有效。"],"用 Cronbach α 评估量表内部一致性，一般 ≥0.7 可接受、≥0.8 较好；逐题计算「删除后 α」找出拉低一致性的题目，但删除前必须确认该题理论上有意义。",[[["先验结构再做信度。","alpha 高不等于有效。"],"用 Cronbach α 评估量表内部一致性，一般 ≥0.7 可接受、≥0.8 较好；逐题计算「删除后 α」找出拉低一致性的题目，但删除前必须确认该题理论上有意义。"],[["维度之间混在一起算。"],"信度应按构念分量表分别计算，全量表一起算会把不同维度稀释；多维度量表要报告每个维度的 α 和维度间相关。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/reliability.py","写入 24 行"]],[["scripts/reliability.py","python",`import pandas as pd
from itertools import combinations

df = pd.read_csv("data/survey.csv")
items = ["Q1", "Q2", "Q3", "Q4"]
k = len(items)
var_sum = df[items].var(ddof=1).sum()
total_var = df[items].sum(axis=1).var(ddof=1)
alpha = k / (k - 1) * (1 - var_sum / total_var)
print("Cronbach alpha =", round(alpha, 3))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-survey-cross","问卷交叉分析",["交叉分析","卡方检验","分组差异","交叉频数表"],["不同性别满意度有差吗","各类用户使用习惯差异","两组选择分布对比"],["先看期望频数。","样本量小用精确检验。"],"用列联表加卡方检验判断两个分类变量是否独立；期望频数低于 5 的格子超过 20% 时改用 Fisher 精确检验。报告效应量（如 Cramér V），别只给 p 值。",[[["先看期望频数。","样本量小用精确检验。"],"用列联表加卡方检验判断两个分类变量是否独立；期望频数低于 5 的格子超过 20% 时改用 Fisher 精确检验。报告效应量（如 Cramér V），别只给 p 值。"],[["交叉维度太多看花眼。"],"按研究假设只保留关键交叉，其余放附录；显著结果用堆叠百分比条形图呈现，比表格更直观。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/cross.py","写入 24 行"]],[["scripts/cross.py","python",`import pandas as pd
from scipy.stats import chi2_contingency

df = pd.read_csv("data/survey.csv")
tab = pd.crosstab(df["gender"], df["satisfied"])
chi2, p, dof, exp = chi2_contingency(tab)
print("chi2 =", round(chi2, 2), "p =", round(p, 4))
print(tab)
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-survey-nps","NPS 计算与解读",["nps 计算","nps 得分计算","推荐者贬损者","满意度问卷指标"],["怎么算 NPS","0 到 10 分怎么归类","NPS 涨了说明什么"],["只看分数会误判。","结合分布看。"],"把 9~10 分记为推荐者、7~8 分为中立、0~6 分为贬损者，NPS = 推荐者占比 − 贬损者占比；报告分数时同时给出样本量和分布，避免小样本下 ±5 分的正常波动被当成趋势。",[[["只看分数会误判。","结合分布看。"],"把 9~10 分记为推荐者、7~8 分为中立、0~6 分为贬损者，NPS = 推荐者占比 − 贬损者占比；报告分数时同时给出样本量和分布，避免小样本下 ±5 分的正常波动被当成趋势。"],[["行业差异很大。"],"NPS 跨行业不可直接比较，重点和自己历史水平及细分客群对比；若某群体 NPS 极低，优先分析其贬损原因而非纠结整体分值。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/nps.py","写入 22 行"]],[["scripts/nps.py","python",`import pandas as pd

df = pd.read_csv("data/survey.csv")
score = df["nps_score"]
promoter = (score >= 9).mean()
detractor = (score <= 6).mean()
print("推荐者:", round(promoter * 100, 1), "%")
print("贬损者:", round(detractor * 100, 1), "%")
print("NPS =", round((promoter - detractor) * 100, 1))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-survey-open","开放题文本分析",["开放题编码","文本归类","关键词提取","用户原声"],["几百条开放评论怎么分析","把留言分成几类","怎么引用用户原话"],["先通读抽样再建类目。","保留原始文本。"],"先随机抽 50~100 条通读归纳主题，建立编码手册并做双人试编码校验一致性；再用关键词匹配批量标注，最后人工抽检校准。输出各类占比 + 典型原声，让结论有据可查。",[[["先通读抽样再建类目。","保留原始文本。"],"先随机抽 50~100 条通读归纳主题，建立编码手册并做双人试编码校验一致性；再用关键词匹配批量标注，最后人工抽检校准。输出各类占比 + 典型原声，让结论有据可查。"],[["回答太短无法归类。"],"保留「其他」桶并统计其占比；若「其他」超过三成，说明类目设置不合理，需要重新归纳而不强行归并。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/open_coding.py","写入 24 行"]],[["scripts/open_coding.py","python",`import pandas as pd

df = pd.read_csv("data/survey.csv")
rules = {"物流": ["快递", "发货", "慢"], "质量": ["质量", "破损", "差"]}
for tag, words in rules.items():
    df[tag] = df["comment"].fillna("").apply(lambda s: any(w in s for w in words))
print(df[list(rules)].mean().round(3))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
# 大数据量时改用 chunksize 分块读取
`]]],
  ["da-survey-weight","样本加权调整",["样本加权","配额调整","权重校准","抽样偏差修正"],["回收样本偏年轻怎么办","男女比例和总体不符","怎么给样本加权"],["先看偏差来自哪里。","权重别太极端。"],"把样本结构与目标总体（如人口普查、用户画像）按关键变量比对，用事后分层或 raking 方法生成权重；权重生成后检查极值，必要时截尾，并报告加权前后关键指标的变化。",[[["先看偏差来自哪里。","权重别太极端。"],"把样本结构与目标总体（如人口普查、用户画像）按关键变量比对，用事后分层或 raking 方法生成权重；权重生成后检查极值，必要时截尾，并报告加权前后关键指标的变化。"],[["加权后方差膨胀。"],"报告有效样本量（Kish 公式）而不是名义样本量；权重方差过大时改用多变量平衡算法或补充抽样。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/weight.py","写入 22 行"]],[["scripts/weight.py","python",`import pandas as pd

df = pd.read_csv("data/survey.csv")
target = {"男": 0.52, "女": 0.48}
actual = df["gender"].value_counts(normalize=True)
df["w"] = df["gender"].map(lambda g: target[g] / actual[g])
print("权重范围:", round(df["w"].min(), 2), "~", round(df["w"].max(), 2))
print("加权满意率:", round((df["satisfied"] * df["w"]).sum() / df["w"].sum(), 3))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-survey-bias","样本代表性与无应答",["样本结构偏差","无应答偏差","覆盖误差","自选择偏差"],["填问卷的都是什么人","只回收了 500 份能用吗","愿意填的人是不是更极端"],["对比可得信息。","声明局限。"],"把应答者与总体在年龄、渠道、活跃度等可得维度上比较，评估选择性偏差；对无应答群体做回访抽样验证差异。结论中明确写出样本范围和不可推广的部分。",[[["对比可得信息。","声明局限。"],"把应答者与总体在年龄、渠道、活跃度等可得维度上比较，评估选择性偏差；对无应答群体做回访抽样验证差异。结论中明确写出样本范围和不可推广的部分。"],[["无法获取总体信息。"],"至少记录回收渠道、时间和激励方式，用应答率而不是绝对份数评估质量；跨批次比较应答结构变化，能暴露潜在的偏差来源。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/sample_bias.md","写入 18 行"]],[["docs/sample_bias.md","markdown",`# 样本评估

回收：1,240 份（发放 8,000，应答率 15.5%）。
渠道：App 弹窗 78%，社群 22%。
结构对比：25 岁以下占 41%，实际用户占 29%。
处理：按年龄×渠道事后分层加权。
局限：沉默用户覆盖不足，结论不适用于非活跃群体。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
> 注意：运行前确认权限与依赖已就绪。
> 相关指标定义见 docs/metrics_dict.md。
> 数据来源以附件中的明细表为准。
> 如发现异常波动，请先核对上游更新时间。
`]]],
  ["da-forecast-intro","需求预测基本思路",["销量预测","时间序列预测","需求预估","预测方案选型"],["下个季度备多少货","怎么做销售预测","预测不准怎么办"],["先选粒度再看方法。","从简单基线开始。"],"预测先明确粒度（品类/周）与用途（备货/预算），再从移动平均、同期均值等基线入手，逐步加入趋势和季节因素；评估时用回测误差对比各方案，别一上来就堆复杂模型。",[[["先选粒度再看方法。","从简单基线开始。"],"预测先明确粒度（品类/周）与用途（备货/预算），再从移动平均、同期均值等基线入手，逐步加入趋势和季节因素；评估时用回测误差对比各方案，别一上来就堆复杂模型。"],[["历史数据很短。"],"用类比法（类似产品曲线）+ 业务调研补齐，并把不确定性显式写出来；数据少于两个周期时，任何复杂模型都不该被信任。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/baseline_forecast.py","写入 22 行"]],[["scripts/baseline_forecast.py","python",`import pandas as pd

s = pd.Series([120, 135, 150, 142, 160, 171])
ma3 = s.rolling(3).mean().iloc[-1]
same_period_last_year = None
print("3 期移动平均:", round(ma3, 1))
print("环比增速均值:", round(s.pct_change().mean(), 3))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
# 大数据量时改用 chunksize 分块读取
`]]],
  ["da-forecast-smoothing","指数平滑",["指数平滑","holt winters","趋势平滑","季节平滑"],["想给近期数据更高权重","数据有明显季节波动","平滑系数怎么选"],["平滑系数由回测决定。","别过度拟合参数。"],"简单指数平滑给近期更高权重，Holt-Winters 额外建模趋势与季节项；α、β、γ 通过在验证集上网格搜索选取，以 MAPE 最小为准。季节周期要先用图确认（周/月/年）。",[[["平滑系数由回测决定。","别过度拟合参数。"],"简单指数平滑给近期更高权重，Holt-Winters 额外建模趋势与季节项；α、β、γ 通过在验证集上网格搜索选取，以 MAPE 最小为准。季节周期要先用图确认（周/月/年）。"],[["促销日破坏模型。"],"把大促标记为外生事件并从训练集中剔除，或对促销期单独建模；否则模型会把偶发峰值当成新常态。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/smoothing.py","写入 24 行"]],[["scripts/smoothing.py","python",`from statsmodels.tsa.holtwinters import ExponentialSmoothing
import pandas as pd

s = pd.Series([100, 110, 130, 125, 140, 160, 150, 170],
              index=pd.date_range("2024-01", periods=8, freq="MS"))
model = ExponentialSmoothing(s, trend="add", seasonal=None).fit()
print("平滑参数:", model.params["smoothing_level"].round(3))
print("未来 3 期:", model.forecast(3).round(1).tolist())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-forecast-regression","回归预测",["回归预测","线性回归","影响因素建模","多元回归"],["价格对销量的影响","哪些因素影响营收","用回归做预测"],["先解释变量可得性。","共线性要处理。"],"把销量作为因变量，价格、投放、节假日、季节等作为自变量做线性或树模型回归；上线前确认这些变量在未来是可提前获得的，否则模型无法用于真实预测。",[[["先解释变量可得性。","共线性要处理。"],"把销量作为因变量，价格、投放、节假日、季节等作为自变量做线性或树模型回归；上线前确认这些变量在未来是可提前获得的，否则模型无法用于真实预测。"],[["R² 很高但预测很差。"],"典型是数据泄漏或过拟合：检查特征里是否混入未来信息，并用时间序列切分验证；宁可少放几个稳健变量。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/reg_forecast.py","写入 26 行"]],[["scripts/reg_forecast.py","python",`import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import TimeSeriesSplit

df = pd.read_csv("data/weekly.csv")
X = df[["price", "spend", "is_holiday"]]
y = df["sales"]
scores = []
for tr, te in TimeSeriesSplit(n_splits=3).split(X):
    m = LinearRegression().fit(X.iloc[tr], y.iloc[tr])
    scores.append(m.score(X.iloc[te], y.iloc[te]))
print("滚动验证 R2:", [round(s, 3) for s in scores])
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
`]]],
  ["da-forecast-error","预测误差评估",["预测误差","mape 计算","rmse 使用","误差指标选择"],["预测得准不准","MAPE 多少算好","用哪个误差指标"],["指标要贴合业务代价。","分场景看误差。"],"常用 MAPE（相对误差，直观但不适用于近零值）、RMSE（放大极端误差）、MAE（稳健）；按业务代价选——库存积压还是缺货更痛决定权重方向。同时报告偏差（bias）判断系统性高估还是低估。",[[["指标要贴合业务代价。","分场景看误差。"],"常用 MAPE（相对误差，直观但不适用于近零值）、RMSE（放大极端误差）、MAE（稳健）；按业务代价选——库存积压还是缺货更痛决定权重方向。同时报告偏差（bias）判断系统性高估还是低估。"],[["误差集中在个别期。"],"拆分误差来源：是趋势拐点没跟上，还是促销/突发事件；对异常期单独标注说明，而不是用平均值掩盖。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/error_metrics.py","写入 22 行"]],[["scripts/error_metrics.py","python",`import numpy as np

act = np.array([100, 120, 130, 150])
pred = np.array([110, 115, 140, 140])
err = pred - act
mape = np.abs(err / act).mean() * 100
rmse = np.sqrt((err ** 2).mean())
bias = err.mean()
print("MAPE:", round(mape, 2), "%")
print("RMSE:", round(rmse, 2))
print("偏差:", round(bias, 2))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-forecast-churn","流失预警模型",["流失预警","流失概率","高风险用户识别","预警名单"],["哪些用户快跑了","怎么提前留住用户","流失名单怎么出"],["先定义流失。","关注可干预人群。"],"先定义流失口径（如连续 30 天未登录且历史有付费），构建行为特征（活跃频次下降、客单价下滑、客诉次数），训练分类模型输出概率；按概率分层推送运营动作，并监控动作后的召回率。",[[["先定义流失。","关注可干预人群。"],"先定义流失口径（如连续 30 天未登录且历史有付费），构建行为特征（活跃频次下降、客单价下滑、客诉次数），训练分类模型输出概率；按概率分层推送运营动作，并监控动作后的召回率。"],[["模型说高风险但用户还在。"],"模型的准确率不等于业务价值：用 uplift 思路评估干预效果，对「本来就会留下」的人群不要浪费优惠资源。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/churn_model.py","写入 26 行"]],[["scripts/churn_model.py","python",`import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.model_selection import train_test_split

df = pd.read_csv("data/user_features.csv")
X = df[["login_7d", "order_30d", "gap_days", "complaints"]]
y = df["churned"]
Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.3, random_state=0)
m = GradientBoostingClassifier().fit(Xtr, ytr)
print("AUC:", round(m.score(Xte, yte), 3))
print(pd.Series(m.feature_importances_, index=X.columns).round(3))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-forecast-feature","特征工程要点",["特征工程","滞后特征","滑动窗口特征","类别编码"],["做预测要准备哪些特征","怎么用历史数据做特征","类别变量怎么进模型"],["特征应先于模型讨论。","避免未来信息。"],"常用特征：滞后值（lag）、滑动均值/标准差、同比、节假日标记、类别 one-hot 或目标编码；所有特征只能用预测时点之前的信息构造，构造后跑一次泄漏自查。",[[["特征应先于模型讨论。","避免未来信息。"],"常用特征：滞后值（lag）、滑动均值/标准差、同比、节假日标记、类别 one-hot 或目标编码；所有特征只能用预测时点之前的信息构造，构造后跑一次泄漏自查。"],[["特征太多模型学不动。"],"先做单变量相关性筛选，再用模型重要性迭代删除；保留可解释的特征，有利于和业务方对齐预测逻辑。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/features.py","写入 24 行"]],[["scripts/features.py","python",`import pandas as pd

df = pd.read_csv("data/daily.csv", parse_dates=["dt"]).sort_values("dt")
df["lag7"] = df["sales"].shift(7)
df["ma14"] = df["sales"].shift(1).rolling(14).mean()
df["dow"] = df["dt"].dt.dayofweek
df["month"] = df["dt"].dt.month
feat = df.dropna(subset=["lag7", "ma14"])
print(feat[["lag7", "ma14", "dow", "month", "sales"]].head())
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-forecast-overfit","过拟合识别与防范",["过拟合","训练集虚高","验证集掉分","泛化能力"],["模型在历史数据上很准","一到新数据就不行","怎么防止过拟合"],["用时间切分验证。","模型别太复杂。"],"时序预测必须用滚动/时间切分验证，不能随机打乱；观察训练与验证误差差距，若训练远好于验证即为过拟合。对策包括减少特征、正则化、缩短回溯窗口，或用集成降低方差。",[[["用时间切分验证。","模型别太复杂。"],"时序预测必须用滚动/时间切分验证，不能随机打乱；观察训练与验证误差差距，若训练远好于验证即为过拟合。对策包括减少特征、正则化、缩短回溯窗口，或用集成降低方差。"],[["每个模型都在验证集上调参。"],"调参只用验证集一次，最终成绩留出测试集；反复在验证集上挑选等价于信息泄漏，测试集会很难看。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/overfit_check.py","写入 24 行"]],[["scripts/overfit_check.py","python",`import pandas as pd
from sklearn.model_selection import TimeSeriesSplit
from sklearn.ensemble import RandomForestRegressor

df = pd.read_csv("data/ts.csv")
X, y = df[["f1", "f2", "f3"]], df["y"]
tscv = TimeSeriesSplit(n_splits=4)
for i, (tr, te) in enumerate(tscv.split(X)):
    m = RandomForestRegressor(n_estimators=100, max_depth=4).fit(X.iloc[tr], y.iloc[tr])
    print(i, round(m.score(X.iloc[tr], y.iloc[tr]), 3), round(m.score(X.iloc[te], y.iloc[te]), 3))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-forecast-interval","预测区间与不确定性",["预测区间","置信带","不确定性量化","分位数预测"],["给个范围而不是一个数","备货留多少安全库存","预测的上下界"],["区间需要历史残差。","明确置信水平。"],"用历史预测残差的分位数构造区间（如 80%/95%），或用 quantile regression 直接输出上下界；把区间用于安全库存或预算弹性，并在报告中说明置信水平和假设条件。",[[["区间需要历史残差。","明确置信水平。"],"用历史预测残差的分位数构造区间（如 80%/95%），或用 quantile regression 直接输出上下界；把区间用于安全库存或预算弹性，并在报告中说明置信水平和假设条件。"],[["区间宽到没有参考价值。"],"缩短预测步长（预测下周比预测明年准）或提高数据频率；若区间仍宽，说明信号不足，应改为情景规划而非单点预测。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/prediction_interval.py","写入 24 行"]],[["scripts/prediction_interval.py","python",`import numpy as np
import pandas as pd

hist_err = pd.read_csv("data/err.csv")["err"]
q_lo = hist_err.quantile(0.10)
q_hi = hist_err.quantile(0.90)
point = 500
print(f"点预测 {point}，80% 区间 [{point + q_lo:.1f}, {point + q_hi:.1f}]")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-crawl-parse","网页数据抓取",["网页抓取","xpath 提取","css 选择器","列表页解析"],["抓商品列表信息","怎么提取页面字段","翻页抓取怎么做"],["先分析页面结构。","优先用接口而不是 html。"],"先看页面是否有可直接调用的 JSON 接口，没有再解析 HTML：用 CSS 选择器或 XPath 提取字段，注意处理懒加载和动态渲染；保存原始 HTML 样本便于调试和回溯。",[[["先分析页面结构。","优先用接口而不是 html。"],"先看页面是否有可直接调用的 JSON 接口，没有再解析 HTML：用 CSS 选择器或 XPath 提取字段，注意处理懒加载和动态渲染；保存原始 HTML 样本便于调试和回溯。"],[["页面改版就抓不到。"],"把字段路径集中配置并加校验规则（数量、格式），页面变更时第一时间告警；重要来源保留双通道（接口+页面）互为备份。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/crawler.py","写入 28 行"]],[["scripts/crawler.py","python",`import requests
from bs4 import BeautifulSoup

def fetch_list(url):
    r = requests.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=10)
    soup = BeautifulSoup(r.text, "html.parser")
    items = []
    for node in soup.select("div.item"):
        items.append({
            "title": node.select_one(".title").get_text(strip=True),
            "price": node.select_one(".price").get_text(strip=True),
        })
    return items

print(fetch_list("https://example.com/list")[:3])
`]]],
  ["da-crawl-incremental","增量抓取与去重",["增量抓取","url 去重","断点续抓","已抓标记"],["只想抓新增的页面","几万个链接怎么去重","爬到一半断了怎么办"],["用稳定唯一键。","记录抓取状态。"],"以规范化的 URL 或业务 ID 作为去重键存入数据库，配合 bloom filter 或唯一索引快速判断是否已抓；任务表记录 pending/done/failed 状态，支持断点续抓与失败重试。",[[["用稳定唯一键。","记录抓取状态。"],"以规范化的 URL 或业务 ID 作为去重键存入数据库，配合 bloom filter 或唯一索引快速判断是否已抓；任务表记录 pending/done/failed 状态，支持断点续抓与失败重试。"],[["重复内容不同链接。"],"对正文做哈希指纹作为第二道去重，识别转载和镜像；同时保留最先发现的链接作为 canonical。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/incremental.py","写入 24 行"]],[["scripts/incremental.py","python",`import hashlib
import sqlite3

conn = sqlite3.connect("data/crawl.db")
conn.execute("CREATE TABLE IF NOT EXISTS seen (uid TEXT PRIMARY KEY, status TEXT)")
def uid_of(url):
    return hashlib.md5(url.split("?")[0].encode()).hexdigest()
def is_new(url):
    cur = conn.execute("SELECT 1 FROM seen WHERE uid=?", (uid_of(url),))
    return cur.fetchone() is None
print(is_new("https://example.com/a"))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-crawl-anti","反爬策略应对",["反爬应对","抓取限流策略","ip 封禁","验证码处理"],["被封 ip 了怎么办","抓取速度怎么控制","遇到验证码怎么处理"],["先礼后兵。","别把对方服务打挂。"],"优先降低频率、加随机延时、复用会话与正常 User-Agent；仍被限制时考虑代理池或官方 API。遇到验证码不要硬刚，记录为人工处理队列；遵守 robots 协议和站点条款是底线。",[[["先礼后兵。","别把对方服务打挂。"],"优先降低频率、加随机延时、复用会话与正常 User-Agent；仍被限制时考虑代理池或官方 API。遇到验证码不要硬刚，记录为人工处理队列；遵守 robots 协议和站点条款是底线。"],[["必须高频抓取的场景。"],"改为订阅对方的 RSS/接口或协商数据合作；技术手段硬撑成本高且不稳定，商业合作往往更划算。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/polite_crawl.py","写入 22 行"]],[["scripts/polite_crawl.py","python",`import random
import time
import requests

for page in range(1, 6):
    url = f"https://example.com/list?page={page}"
    r = requests.get(url, headers={"User-Agent": "research-bot/1.0"}, timeout=10)
    if r.status_code == 429:
        time.sleep(30)
        continue
    time.sleep(random.uniform(1.5, 3.0))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-crawl-storage","抓取数据入库",["采集结果落库","爬取结果存储","批量写入","结构化落地"],["抓下来的数据存哪","怎么批量写数据库","先存文件还是入库"],["先结构化再持久化。","保留抓取时间。"],"把字段统一成结构化记录后批量写入 SQLite/MySQL，写入时附带抓取时间、来源 URL 和批次号；文件方案（JSONL/CSV）适合先落地再清洗，大规模场景建议直接入库加索引。",[[["先结构化再持久化。","保留抓取时间。"],"把字段统一成结构化记录后批量写入 SQLite/MySQL，写入时附带抓取时间、来源 URL 和批次号；文件方案（JSONL/CSV）适合先落地再清洗，大规模场景建议直接入库加索引。"],[["写入性能不够。"],"用 executemany 批量提交代替逐条 insert，并临时关闭索引、写完再重建；同时设置重试与幂等键，避免重复抓取造成重复数据。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/store.py","写入 24 行"]],[["scripts/store.py","python",`import sqlite3

rows = [("a", 10), ("b", 20), ("c", 30)]
conn = sqlite3.connect("data/crawl.db")
conn.executemany("INSERT OR IGNORE INTO item(name, price) VALUES (?, ?)", rows)
conn.commit()
print("total:", conn.execute("SELECT COUNT(*) FROM item").fetchone()[0])
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
# 大数据量时改用 chunksize 分块读取
`]]],
  ["da-crawl-quality","采集数据质检",["采集质检","字段缺失率","抓取完整性","数据校验"],["怎么知道有没有抓漏","字段经常抓空","抓取质量怎么评估"],["定义验收标准。","监控而非抽查。"],"为每批抓取数据设校验规则：记录数波动范围、关键字段非空率、取值域合法性、重复率；产出质检报告并在超阈值时阻断后续流程，避免脏数据流进分析。",[[["定义验收标准。","监控而非抽查。"],"为每批抓取数据设校验规则：记录数波动范围、关键字段非空率、取值域合法性、重复率；产出质检报告并在超阈值时阻断后续流程，避免脏数据流进分析。"],[["偶发缺字段。"],"区分「源站就没有」和「解析失败」：前者补默认值并标注，后者要修复选择器；用同页面的历史成功样本回归验证修复效果。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/quality_check.py","写入 24 行"]],[["scripts/quality_check.py","python",`import pandas as pd

df = pd.read_csv("out/crawled.csv")
report = {
    "记录数": len(df),
    "价格缺失率": round(df["price"].isna().mean(), 4),
    "重复率": round(df.duplicated(subset=["url"]).mean(), 4),
}
print(report)
assert report["价格缺失率"] < 0.05, "缺失超标"
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-anomaly-find","指标异常定位",["指标异常","突变定位","离群点检测","异常评分"],["昨天订单突然掉了","找出异常的日子","哪些门店数据不对劲"],["先确认不是口径问题。","再看统计异常。"],"先排除埋点、口径和节假日等已知原因，再用同比/环比偏离、Z-score 或孤立森林定位异常点；输出异常时间、影响范围和可能关联因素，给出下一步排查清单而不是直接下结论。",[[["先确认不是口径问题。","再看统计异常。"],"先排除埋点、口径和节假日等已知原因，再用同比/环比偏离、Z-score 或孤立森林定位异常点；输出异常时间、影响范围和可能关联因素，给出下一步排查清单而不是直接下结论。"],[["异常是缓慢漂移不是突降。"],"改用趋势分解（STL）看残差序列，或使用滑动窗口的 CUSUM 方法；对漂移型异常，固定阈值往往太迟钝。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/anomaly.py","写入 26 行"]],[["scripts/anomaly.py","python",`import pandas as pd

df = pd.read_csv("data/daily.csv")
df["z"] = (df["value"] - df["value"].rolling(30).mean()) / df["value"].rolling(30).std()
bad = df[df["z"].abs() > 3]
print(bad[["dt", "value", "z"]].round(2))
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
  ["da-metric-attribution","指标异动排查",["异动排查","涨跌原因定位","维度贡献","问题归因"],["转化率为什么降了","GMV 掉了找原因","哪个渠道拖后腿"],["先拆分再下钻。","按贡献排序。"],"把总指标按渠道、品类、地区等维度拆解，计算各部分对总变动的贡献（量差/占比差）；优先下钻到贡献最大的两三个维度，结合活动和版本记录提出假设并验证。",[[["先拆分再下钻。","按贡献排序。"],"把总指标按渠道、品类、地区等维度拆解，计算各部分对总变动的贡献（量差/占比差）；优先下钻到贡献最大的两三个维度，结合活动和版本记录提出假设并验证。"],[["多因素同时变化。"],"用连环替代法或 Shapley 值分配交叉影响，并明确说明分配方式；无法验证的假设应标注为待查项而非结论。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/attribution.py","写入 26 行"]],[["scripts/attribution.py","python",`import pandas as pd

df = pd.read_csv("data/channel.csv")
piv = df.pivot_table(index="channel", columns="month", values="gmv", aggfunc="sum")
delta = piv["2月"] - piv["1月"]
print((delta / delta.sum() * 100).round(1).sort_values())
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
  ["da-corr-cause","相关不等于因果",["相关性因果","混杂因素","伪相关","因果推断思路"],["两个指标一起涨","相关系数很高能说明什么","怎么证明是因果"],["先怀疑第三变量。","用实验或准实验。"],"相关只说明共同变化，可能来自共同原因、反向因果或巧合；验证因果优先用随机实验，条件不满足时可用双重差分、断点回归、工具变量等准实验方法，并明确假设前提。",[[["先怀疑第三变量。","用实验或准实验。"],"相关只说明共同变化，可能来自共同原因、反向因果或巧合；验证因果优先用随机实验，条件不满足时可用双重差分、断点回归、工具变量等准实验方法，并明确假设前提。"],[["只能观察不能实验。"],"至少做时间先后检验与分层稳健性检查，报告效应在不同子群体的方向一致性；把「不能确定因果」写进结论，比强行归因更可信。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/causal_note.md","写入 20 行"]],[["docs/causal_note.md","markdown",`# 因果判断清单

1. 时间上原因先于结果发生。
2. 排除季节性、活动、口径变更等共同原因。
3. 分层后关系是否仍然成立。
4. 是否存在剂量反应（强度越大效应越大）。
5. 有无实验或准实验证据支持。
任一条不满足，只能表述为「相关」。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
> 注意：运行前确认权限与依赖已就绪。
> 相关指标定义见 docs/metrics_dict.md。
> 数据来源以附件中的明细表为准。
`]]],
  ["da-cluster-user","用户聚类分群",["用户聚类","kmeans 分群","相似用户分组","客群划分"],["把用户自动分成几群","聚类选几个类别","不同群体特征差异"],["先标准化再聚类。","K 要用业务判断。"],"选取行为特征（频次、金额、活跃时段），标准化后用 KMeans 聚类；用肘部法则和轮廓系数辅助选 K，但群数和命名必须由业务含义决定，最后为每群生成可解释的画像描述。",[[["先标准化再聚类。","K 要用业务判断。"],"选取行为特征（频次、金额、活跃时段），标准化后用 KMeans 聚类；用肘部法则和轮廓系数辅助选 K，但群数和命名必须由业务含义决定，最后为每群生成可解释的画像描述。"],[["群间差异说不清。"],"降低维度或减少特征，做消融看哪些变量真正区分群体；若任何特征组合都分不出稳定群，说明用户行为本就连续，不必强行分群。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/cluster.py","写入 26 行"]],[["scripts/cluster.py","python",`import pandas as pd
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler

df = pd.read_csv("data/user_features.csv")
X = StandardScaler().fit_transform(df[["freq", "amount", "recency"]])
km = KMeans(n_clusters=4, random_state=0).fit(X)
df["cluster"] = km.labels_
print(df.groupby("cluster")[["freq", "amount", "recency"]].mean().round(2))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-pca-dim","PCA 降维",["pca 降维","主成分分析","高维可视化","特征压缩"],["指标太多想压缩","把多维数据画在平面上","pca 解释方差"],["先看量纲一致。","解释主成分含义。"],"对标准化后的多维指标做 PCA，按累计解释方差选择主成分数量；用载荷矩阵解释每个主成分代表什么，再在二维散点图上观察样本分布，作为聚类或异常识别的前置步骤。",[[["先看量纲一致。","解释主成分含义。"],"对标准化后的多维指标做 PCA，按累计解释方差选择主成分数量；用载荷矩阵解释每个主成分代表什么，再在二维散点图上观察样本分布，作为聚类或异常识别的前置步骤。"],[["主成分难以命名。"],"载荷过于均匀时说明变量本来就相互独立，降维收益有限；此时不如改用相关性筛选或分层展示。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/pca.py","写入 24 行"]],[["scripts/pca.py","python",`import pandas as pd
from sklearn.decomposition import PCA
from sklearn.preprocessing import StandardScaler

df = pd.read_csv("data/metrics.csv")
X = StandardScaler().fit_transform(df)
pca = PCA(n_components=0.9).fit(X)
print("保留主成分:", pca.n_components_)
print("解释方差:", pca.explained_variance_ratio_.round(3))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
`]]],
  ["da-text-sentiment","评论情感分析",["情感分析","评论正负面","文本打分","舆情倾向"],["用户评价是好评还是差评","给评论打情感分","看舆情整体倾向"],["先抽样校准。","警惕反讽。"],"有标注数据时训练分类模型，无标注时用词典/预训练模型打分；先用人工抽样校准准确率（尤其注意反讽和否定词），再统计正负占比并按维度（物流、质量）拆分。",[[["先抽样校准。","警惕反讽。"],"有标注数据时训练分类模型，无标注时用词典/预训练模型打分；先用人工抽样校准准确率（尤其注意反讽和否定词），再统计正负占比并按维度（物流、质量）拆分。"],[["情感分布极端两极化。"],"检查是不是默认好评机制导致的；同时看中性评价的具体文本，这里往往藏着可改进的产品问题。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/sentiment.py","写入 24 行"]],[["scripts/sentiment.py","python",`from collections import Counter
import pandas as pd

pos = ["好", "快", "满意", "推荐"]
neg = ["差", "慢", "破损", "失望"]
df = pd.read_csv("data/comments.csv")
def score(t):
    t = str(t)
    return sum(w in t for w in pos) - sum(w in t for w in neg)
df["s"] = df["comment"].map(score)
print(Counter(df["s"] > 0))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-text-keyword","关键词抽取",["关键词抽取","tf-idf","主题词提取","高频短语"],["从文本里提取关键词","tf-idf 怎么用","评论里的核心诉求"],["先清洗分词。","停用词要全。"],"中文先分词并去停用词，用 TF-IDF 或 TextRank 抽取关键词；短文本场景 TF-IDF 不稳定，可改用词频加领域词典。抽取后人工合并同义词条，并按主题归类输出。",[[["先清洗分词。","停用词要全。"],"中文先分词并去停用词，用 TF-IDF 或 TextRank 抽取关键词；短文本场景 TF-IDF 不稳定，可改用词频加领域词典。抽取后人工合并同义词条，并按主题归类输出。"],[["同一诉求多种说法。"],"建立同义词归并表（如「快递/物流/发货」），否则关键词会碎成一地；归并表随语料积累持续更新。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/keyword.py","写入 24 行"]],[["scripts/keyword.py","python",`import jieba.analyse
import pandas as pd

df = pd.read_csv("data/comments.csv")
text = " ".join(df["comment"].astype(str))
words = jieba.analyse.extract_tags(text, topK=30, withWeight=True)
for w, s in words[:15]:
    print(w, round(s, 4))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-sensitivity-analysis","敏感性分析",["敏感性分析","单因素变动","临界点测算","情景对比"],["成本涨 10% 会怎样","哪个因素最敏感","做到什么程度就不亏"],["一次只动一个变量。","给出可接受区间。"],"保持其他条件不变，逐个调整关键假设（价格、成本、转化率），观察目标指标（利润、ROI）的变化幅度并排序；找到使结论反转的临界点，写成「只要 X 不超过 Y 就可行」的形式。",[[["一次只动一个变量。","给出可接受区间。"],"保持其他条件不变，逐个调整关键假设（价格、成本、转化率），观察目标指标（利润、ROI）的变化幅度并排序；找到使结论反转的临界点，写成「只要 X 不超过 Y 就可行」的形式。"],[["因素之间相互关联。"],"补充多因素情景（乐观/基准/悲观三档），用龙卷风图展示单因素敏感度，两者结合才能覆盖现实中的联动变化。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/sensitivity.py","写入 26 行"]],[["scripts/sensitivity.py","python",`base_price, base_vol, base_cost = 100, 1000, 60

def profit(p, v, c):
    return (p - c) * v

scenarios = {"基准": (100, 1000, 60)}
for dp in (-0.1, 0.1):
    scenarios[f"价格{int(dp*100)}%"] = (base_price*(1+dp), base_vol, base_cost)
for name, (p, v, c) in scenarios.items():
    print(name, profit(p, v, c))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-monte-carlo-risk","蒙特卡洛风险模拟",["蒙特卡洛","风险模拟","概率分布预测","随机抽样情景"],["想看看最坏情况概率","结果的不确定性有多大","随机模拟一千次"],["输入分布要合理。","解释收敛性。"],"把关键假设设为概率分布（价格波动、需求偏差），随机抽样上千次跑出结果分布，输出 P10/P50/P90 与亏损概率；分布假设必须有依据，并用历史数据做回测校验。",[[["输入分布要合理。","解释收敛性。"],"把关键假设设为概率分布（价格波动、需求偏差），随机抽样上千次跑出结果分布，输出 P10/P50/P90 与亏损概率；分布假设必须有依据，并用历史数据做回测校验。"],[["输入全是猜的。"],"明确区分「有数据支撑的分布」和「主观假设」，对后者做敏感性测试并披露；不确定时给情景区间而非精确概率。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/monte_carlo.py","写入 26 行"]],[["scripts/monte_carlo.py","python",`import numpy as np

rng = np.random.default_rng(0)
n = 20000
price = rng.normal(100, 5, n)
vol = rng.normal(1000, 150, n)
cost = rng.normal(60, 3, n)
profit = (price - cost) * vol
print("P10:", round(np.percentile(profit, 10), 0))
print("P50:", round(np.percentile(profit, 50), 0))
print("P90:", round(np.percentile(profit, 90), 0))
print("亏损概率:", round((profit < 0).mean() * 100, 2), "%")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
`]]],
  ["da-decision-tree","决策树建模",["决策树","特征重要性","可解释模型","分类规则"],["想让模型给出规则","哪些特征最重要","决策树过拟合怎么办"],["树深要限制。","用验证集剪枝。"],"决策树擅长处理非线性关系且规则可读，适合给出业务规则；通过限制 max_depth、min_samples_leaf 防止过拟合，用特征重要性和 SHAP 值解释驱动因素，最后把规则翻译成运营策略。",[[["树深要限制。","用验证集剪枝。"],"决策树擅长处理非线性关系且规则可读，适合给出业务规则；通过限制 max_depth、min_samples_leaf 防止过拟合，用特征重要性和 SHAP 值解释驱动因素，最后把规则翻译成运营策略。"],[["规则太碎记不住。"],"剪枝到 3~4 层，并把叶子节点的条件合并成一句话；树只用于发现方向，落地规则还需业务确认。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/tree_model.py","写入 26 行"]],[["scripts/tree_model.py","python",`import pandas as pd
from sklearn.tree import DecisionTreeClassifier, export_text

df = pd.read_csv("data/churn.csv")
X = df[["active_days", "orders", "complaints"]]
y = df["churned"]
tree = DecisionTreeClassifier(max_depth=3, min_samples_leaf=50).fit(X, y)
print(export_text(tree, feature_names=list(X.columns)))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-benchmark","竞品与对标分析",["对标分析","竞品基准对比","行业基准","差距拆解"],["我们和竞品差在哪","行业平均转化率多少","怎么定对标对象"],["口径可比才有意义。","选 2~3 个对象。"],"选择与自身商业模式接近的对标对象，统一指标口径后再比较（用户、场景、时间范围都要对齐）；输出差距大小、形成原因的假设和优先级，而不是单纯罗列数字。",[[["口径可比才有意义。","选 2~3 个对象。"],"选择与自身商业模式接近的对标对象，统一指标口径后再比较（用户、场景、时间范围都要对齐）；输出差距大小、形成原因的假设和优先级，而不是单纯罗列数字。"],[["拿不到竞品真实数据。"],"用公开财报、行业报告和第三方监测拼接，注明来源与估算误差；对无法验证的指标只做定性判断，不伪造精确值。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/benchmark.md","写入 20 行"]],[["docs/benchmark.md","markdown",`# 对标框架

对象：A（直接竞品）、B（跨行业标杆）
指标：转化率、客单价、复购率、获客成本
口径：均为同一季度、同一用户定义
差距：转化率低 1.8pp，主因在支付步骤多一步
行动：优先简化结算流程，预期回收 0.8pp
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
> 注意：运行前确认权限与依赖已就绪。
> 相关指标定义见 docs/metrics_dict.md。
> 数据来源以附件中的明细表为准。
> 如发现异常波动，请先核对上游更新时间。
`]]],
  ["da-price-elasticity","价格弹性分析",["价格弹性","降价效果预估","需求对价格敏感","定价测试"],["降价 5% 能多卖多少","用户是不是在意价格","怎么评估涨价影响"],["用历史或实验估计。","分客群看弹性。"],"价格弹性 = 需求量变化百分比 / 价格变化百分比，可用历史回归或 A/B 调价实验估计；弹性绝对值大于 1 为敏感，小于 1 为不敏感。不同客群和品类差异很大，定价应分组决策。",[[["用历史或实验估计。","分客群看弹性。"],"价格弹性 = 需求量变化百分比 / 价格变化百分比，可用历史回归或 A/B 调价实验估计；弹性绝对值大于 1 为敏感，小于 1 为不敏感。不同客群和品类差异很大，定价应分组决策。"],[["没有价格变动数据。"],"用区域试点、限时折扣做准实验，控制同期活动和季节因素；无法取得可信估计时，先小范围测试再外推。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/elasticity.py","写入 24 行"]],[["scripts/elasticity.py","python",`import numpy as np

price = np.array([100, 105, 95, 110])
qty = np.array([1000, 930, 1080, 880])
lp, lq = np.log(price), np.log(qty)
beta = np.polyfit(lp, lq, 1)[0]
print("弹性系数:", round(beta, 2))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
# 大数据量时改用 chunksize 分块读取
`]]],
  ["da-inventory-turn","库存周转分析",["周转效率分析","呆滞库存","库龄分析","缺货率"],["仓库积压怎么算","哪些 sku 卖不动","周转天数多少合理"],["区分行业基准。","看库龄结构。"],"周转率 = 期间出货成本 / 平均库存金额，周转天数 = 周期天数 / 周转率；把 SKU 按动销分为畅销、正常、滞销、呆滞，对呆滞品制定清货策略，并监控缺货率作为对冲。",[[["区分行业基准。","看库龄结构。"],"周转率 = 期间出货成本 / 平均库存金额，周转天数 = 周期天数 / 周转率；把 SKU 按动销分为畅销、正常、滞销、呆滞，对呆滞品制定清货策略，并监控缺货率作为对冲。"],[["促销扰动严重。"],"剔除大促期间数据或用滚动平均，避免把季节性波动当成结构性问题；同时关注供应商交货周期，它决定安全库存水平。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/inventory.py","写入 24 行"]],[["scripts/inventory.py","python",`import pandas as pd

df = pd.read_csv("data/sku.csv")
g = df.groupby("sku").agg(out=("qty", "sum"), stock=("stock", "mean"))
g["turn_days"] = 90 * g["stock"] / g["out"]
print(g.sort_values("turn_days", ascending=False).head(8).round(1))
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
  ["da-activity-review","活动效果复盘",["活动复盘","大促效果评估","roi 计算","活动增量"],["这次活动效果怎么样","算不算划算","和上次活动比如何"],["要设对照或反事实。","别只算直接成交。"],"复盘需回答三个问题：带来了多少增量（而非总成交）、获取成本是否可接受、对后续留存有何影响。有对照用实验，没有则用活动前后对比并扣除自然增长，明确说明估算方法。",[[["要设对照或反事实。","别只算直接成交。"],"复盘需回答三个问题：带来了多少增量（而非总成交）、获取成本是否可接受、对后续留存有何影响。有对照用实验，没有则用活动前后对比并扣除自然增长，明确说明估算方法。"],[["活动期间自然流量也高。"],"用双重差分（活动城市 vs 非活动城市）估计净增量；若无法构造对照，至少报告活动前的基线趋势和不确定性范围。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/activity_review.md","写入 22 行"]],[["docs/activity_review.md","markdown",`# 618 复盘摘要

投入：补贴 220 万，投放 80 万。
直接成交：1,850 万，ROI 5.9。
净增量（DID）：约 1,020 万。
新客占比：31%，次月留存 18%。
结论：拉新有效但复购不足，下次需加复购钩子。
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
> 注意：运行前确认权限与依赖已就绪。
> 相关指标定义见 docs/metrics_dict.md。
> 数据来源以附件中的明细表为准。
> 如发现异常波动，请先核对上游更新时间。
`]]],
  ["da-channel-roi","渠道投入产出",["渠道 roi","投放效率","获客成本对比","预算分配"],["哪个渠道值得投","roi 怎么算才公平","预算怎么分配"],["统一归因窗口。","考虑品牌价值。"],"ROI = 渠道带来的毛利 / 渠道投入；各渠道用同一归因窗口和去重规则后再比较，注意最后点击归因会高估品牌词、低估种草渠道。预算再分配以边际 ROI 为准而不是平均 ROI。",[[["统一归因窗口。","考虑品牌价值。"],"ROI = 渠道带来的毛利 / 渠道投入；各渠道用同一归因窗口和去重规则后再比较，注意最后点击归因会高估品牌词、低估种草渠道。预算再分配以边际 ROI 为准而不是平均 ROI。"],[["平均 roi 高但加量就掉。"],"做分渠道的投放梯度测试，观察边际效果递减曲线；优先把预算加在边际收益仍高于目标的渠道上。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/channel_roi.py","写入 22 行"]],[["scripts/channel_roi.py","python",`import pandas as pd

df = pd.read_csv("data/channel.csv")
df["roi"] = df["gmv"] * df["margin"] / df["cost"]
df["cac"] = df["cost"] / df["new_users"]
print(df[["channel", "cost", "roi", "cac"]].sort_values("roi", ascending=False).round(2))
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
  ["da-member-value","会员价值与权益",["会员价值","付费会员分析","会员权益设计","续费率"],["会员值不值得做","续费率高说明什么","权益怎么定才有吸引力"],["看增量而非存量。","警惕逆向选择。"],"会员价值的核心是「付费后的消费增量」，要对比会员与非会员在相近特征下的频次与客单差异；续费率反映价值认可，但需结合获客成本和权益成本判断净收益。",[[["看增量而非存量。","警惕逆向选择。"],"会员价值的核心是「付费后的消费增量」，要对比会员与非会员在相近特征下的频次与客单差异；续费率反映价值认可，但需结合获客成本和权益成本判断净收益。"],[["会员本来就消费高。"],"用倾向得分匹配构造可比对照组，剥离自选择偏差；只看会员自身的前后变化会把自然高消费误当会员收益。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/member.py","写入 22 行"]],[["scripts/member.py","python",`import pandas as pd

df = pd.read_csv("data/member.csv")
g = df.groupby("is_member")[["order_freq", "aov", "renew"]].mean()
print(g.round(3))
print("会员溢价:", round(g.loc[1, "order_freq"] / g.loc[0, "order_freq"] - 1, 3))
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
  ["da-chart-radar","雷达图与多维对比",["多维雷达对比","多维指标对比","能力评分卡","维度打分"],["几个维度一起看","想做产品能力对比","多个指标如何打分展示"],["维度数量适中。","统一量纲。"],"雷达图适合展示少量维度（5~8 个）的相对位置；各轴必须归一化到同一区间并标注方向（越大越好还是越小越好），否则图形会误导；维度多时改用平行坐标或分面小图。",[[["维度数量适中。","统一量纲。"],"雷达图适合展示少量维度（5~8 个）的相对位置；各轴必须归一化到同一区间并标注方向（越大越好还是越小越好），否则图形会误导；维度多时改用平行坐标或分面小图。"],[["各维度量纲差异大。"],"做 min-max 归一化并在图上标注原始单位，或干脆拆成多张进度条图；不要用雷达面积大小比较总分。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","web/radar.html","写入 28 行"]],[["web/radar.html","html",`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><script src="https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js"></script></head>
<body>
<div id="chart" style="width:640px;height:480px"></div>
<script>
  const chart = echarts.init(document.getElementById("chart"));
  chart.setOption({
    radar: { indicator: [
      { name: "物流", max: 100 }, { name: "质量", max: 100 },
      { name: "价格", max: 100 }, { name: "服务", max: 100 }
    ]},
    series: [{ type: "radar", data: [
      { value: [80, 72, 85, 68], name: "我司" },
      { value: [75, 78, 70, 80], name: "竞品" }
    ]}]
  });
</script>
</body>
</html>
`]]],
  ["da-chart-sunburst","旭日图层级占比",["旭日图","层级占比","嵌套构成"," drilldown 图"],["看多层级构成占比","大类小类一起展示","层级下钻可视化"],["层级不宜过深。","颜色要延续。"],"旭日图用多层圆环表达层级占比，内层是大类、外层是子类；配合点击下钻交互，适合类目/地域的构成分析。层级超过三层或末级类别过多时改用树图或矩形树图。",[[["层级不宜过深。","颜色要延续。"],"旭日图用多层圆环表达层级占比，内层是大类、外层是子类；配合点击下钻交互，适合类目/地域的构成分析。层级超过三层或末级类别过多时改用树图或矩形树图。"],[["只看整体占比。"],"同时提供表格数值，图形负责直觉、表格负责精度；为每一层设置统一的色相渐变，便于读者追踪归属。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","web/sunburst.html","写入 28 行"]],[["web/sunburst.html","html",`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><script src="https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js"></script></head>
<body>
<div id="chart" style="width:640px;height:480px"></div>
<script>
  const chart = echarts.init(document.getElementById("chart"));
  chart.setOption({
    series: [{
      type: "sunburst",
      data: [
        { name: "食品", value: 60, children: [
          { name: "零食", value: 30 }, { name: "生鲜", value: 30 } ] },
        { name: "日用", value: 40, children: [
          { name: "清洁", value: 25 }, { name: "纸品", value: 15 } ] }
      ]
    }]
  });
</script>
</body>
</html>
`]]],
  ["da-data-dictionary","指标口径字典",["指标字典","口径文档","指标定义表","命名规范"],["指标口径写在哪","新人看不懂指标","怎么统一命名"],["一个指标一个定义。","标注责任人。"],"建立指标字典：名称、英文名、口径公式、分子分母、统计粒度、数据源、更新频率、负责人；新增或变更走评审流程并记录版本。字典与报表链接，任何人都能追溯到源表。",[[["一个指标一个定义。","标注责任人。"],"建立指标字典：名称、英文名、口径公式、分子分母、统计粒度、数据源、更新频率、负责人；新增或变更走评审流程并记录版本。字典与报表链接，任何人都能追溯到源表。"],[["字典写完没人维护。"],"把字典挂在报表页面上并支持一键反馈，定期扫描「无主指标」和长期未更新条目；失修的字典比没有更危险。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/metrics_dict.md","写入 20 行"]],[["docs/metrics_dict.md","markdown",`# 指标字典（节选）

| 指标 | 口径 | 粒度 | 来源 | owner |
| --- | --- | --- | --- | --- |
| 下单转化率 | 下单 UV / 详情页 UV | 日 | dwd_event | 张三 |
| GMV | 支付成功金额扣退款 | 日 | dwd_pay | 李四 |
| 复购率 | 90 天内二次下单用户占比 | 月 | dws_user | 王五 |
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
> 注意：运行前确认权限与依赖已就绪。
> 相关指标定义见 docs/metrics_dict.md。
> 数据来源以附件中的明细表为准。
> 如发现异常波动，请先核对上游更新时间。
`]]],
  ["da-report-validation","报表数据校验",["报表校验","数据对账","异常值复核","上线前检查"],["报表发出去前要检查什么","和源系统对不上数","数据发错了怎么办"],["规则前置。","保留快照。"],"发布前跑校验清单：行数量级波动、关键比率上下界、空值率、重复率、跨表一致性；任何一项超阈值则阻断发布并通知负责人。历史版本留档，出错时可快速回滚和追溯。",[[["规则前置。","保留快照。"],"发布前跑校验清单：行数量级波动、关键比率上下界、空值率、重复率、跨表一致性；任何一项超阈值则阻断发布并通知负责人。历史版本留档，出错时可快速回滚和追溯。"],[["校验太多拖慢发布。"],"分级校验：核心指标实时强校验，辅助指标每日离线抽检；同时把常见异常做成自动修复建议，减少人工反复核对。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/report_check.py","写入 24 行"]],[["scripts/report_check.py","python",`import pandas as pd

df = pd.read_csv("out/daily.csv")
checks = {
    "行数>0": len(df) > 0,
    "转化率<=1": df["cvr"].max() <= 1,
    "日期唯一": df["dt"].is_unique,
}
for name, ok in checks.items():
    print(name, "PASS" if ok else "FAIL")
assert all(checks.values()), "校验未通过"
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-schedule-alert","任务失败告警",["任务告警","调度失败处理","数据未产出","依赖等待"],["脚本没跑成功怎么通知","上游数据没到怎么办","怎么设置重试"],["告警要带上下文。","失败要有人认领。"],"定时任务需配置失败重试、超时终止和分级告警：延迟类告警发群消息，数据缺失类告警必须电话或强提醒；告警内容包含任务名、批次时间、日志链接和可能影响，避免收到一堆无效通知。",[[["告警要带上下文。","失败要有人认领。"],"定时任务需配置失败重试、超时终止和分级告警：延迟类告警发群消息，数据缺失类告警必须电话或强提醒；告警内容包含任务名、批次时间、日志链接和可能影响，避免收到一堆无效通知。"],[["告警太多被无视。"],"按影响面合并告警并设置静默窗口，只有持续失败或关键指标受损才升级；每月复盘告警有效性，淘汰噪声规则。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/task_monitor.py","写入 24 行"]],[["scripts/task_monitor.py","python",`import subprocess

cmd = ["python", "daily_report.py"]
for attempt in range(3):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode == 0:
        print("ok")
        break
    print("retry", attempt + 1, r.stderr[-200:])
else:
    raise SystemExit("任务失败，发送告警")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-sql-topn","SQL 分组取前 N",["窗口函数取前","分组最高记录","组内名次截取","窗口排名"],["每个渠道最畅销的三个商品","各区域销售额最高的店","取每组第一行"],["先想清楚并列怎么处理。","dense_rank 与 row_number 区别。"],"用 ROW_NUMBER() OVER (PARTITION BY 分组 ORDER BY 指标 DESC) 编号后过滤 rn<=N；需要并列同名次时用 DENSE_RANK；只要一条且可接受任意取值时可用 DISTINCT ON 或 GROUP BY 取 MAX。",[[["先想清楚并列怎么处理。","dense_rank 与 row_number 区别。"],"用 ROW_NUMBER() OVER (PARTITION BY 分组 ORDER BY 指标 DESC) 编号后过滤 rn<=N；需要并列同名次时用 DENSE_RANK；只要一条且可接受任意取值时可用 DISTINCT ON 或 GROUP BY 取 MAX。"],[["并列时结果不确定。"],"明确 tie-breaker 规则（如再按 id 排序）并写进注释；向业务确认并列是否需要全部保留，避免口径争议。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/topn.sql","写入 16 行"]],[["scripts/topn.sql","sql",`WITH ranked AS (
  SELECT channel, product, SUM(amount) AS amt,
         ROW_NUMBER() OVER (PARTITION BY channel ORDER BY SUM(amount) DESC) AS rn
  FROM dwd_order_detail
  WHERE dt = CURRENT_DATE - 1
  GROUP BY channel, product
)
SELECT channel, product, amt
FROM ranked
WHERE rn <= 3;
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
`]]],
  ["da-sql-sequence-gap","SQL 连续行为与间隔",["连续登录天数","行为间隔分析","会话切分","空档识别"],["算用户连续签到","两次购买间隔","怎么切分会话"],["先定义超时阈值。","窗口函数差值法。"],"用 LAG 取上一次时间，按阈值判断是否中断，再用累加标记分组求连续段；时间序列出现空档时同样方法可识别断档区间，用于留存或活跃分析。",[[["先定义超时阈值。","窗口函数差值法。"],"用 LAG 取上一次时间，按阈值判断是否中断，再用累加标记分组求连续段；时间序列出现空档时同样方法可识别断档区间，用于留存或活跃分析。"],[["跨天边界问题。"],"统一用同一时区并对时间戳取整到自然日；若业务以自然周为单位，注意时区切换和夏令时影响。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/gap.sql","写入 14 行"]],[["scripts/gap.sql","sql",`SELECT user_id, dt,
       dt - LAG(dt) OVER (PARTITION BY user_id ORDER BY dt) AS gap
FROM dwd_active_day
WHERE dt >= CURRENT_DATE - 30;
-- 连续段标记可用累加分组实现
-- 结果字段需与指标口径文档核对
-- 建议保留日期分区条件，减少扫描量
-- 结果可导出给下游报表使用
-- 关联键已确认唯一，避免行数膨胀
-- 空值默认不计入分子，需在报告中说明
-- 日期口径统一按自然日处理
-- 若数据量过大，改为按天循环执行
-- 输出前先用 COUNT(*) 校验量级
-- 该查询只读，不会修改业务表
-- 如需按周汇总，把 dt 截断到周一
`]]],
  ["da-excel-multiheader","多级表头报表导出",["多级表头","合并单元格导出","表头样式","报表模板"],["导出带两行表头的表","单元格合并怎么弄","做个固定格式的报表"],["先规划行列结构。","样式与数据分离。"],"用 openpyxl/pandas 写出多级表头：合并单元格 + 逐行写入；把标题、表头、数据区分区，冻结首行、设置列宽与千分位格式。模板固定后每次只替换数据区，保证版式一致。",[[["先规划行列结构。","样式与数据分离。"],"用 openpyxl/pandas 写出多级表头：合并单元格 + 逐行写入；把标题、表头、数据区分区，冻结首行、设置列宽与千分位格式。模板固定后每次只替换数据区，保证版式一致。"],[["合并单元格影响筛选。"],"正式交付给业务的表保持扁平化（一级表头），多级表头仅用于展示页；另存一份分析用的干净数据表供二次加工。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/export_header.py","写入 24 行"]],[["scripts/export_header.py","python",`from openpyxl import Workbook
from openpyxl.styles import Font, Alignment

wb = Workbook(); ws = wb.active
ws.merge_cells("A1:A2"); ws["A1"] = "月份"
ws.merge_cells("B1:C1"); ws["B1"] = "销售"
ws["B2"] = "数量"; ws["C2"] = "金额"
for c in ["A1", "B1"]:
    ws[c].font = Font(bold=True); ws[c].alignment = Alignment(horizontal="center")
ws.append([]); ws.append(["1月", 120, 45600])
wb.save("out/report.xlsx")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
`]]],
  ["da-excel-review","表格审阅与批注",["表格批注","数据留痕","审阅意见","修订记录"],["想在表里写备注","改过的数要留痕","给别人审的表怎么做"],["批注与修订分开。","重要修改写原因。"],"用单元格批注记录口径疑问和处理方式，用单独字段记录每次修改的原因、时间和操作人；正式发布前清理临时批注，把结论沉淀进口径字典。",[[["批注与修订分开。","重要修改写原因。"],"用单元格批注记录口径疑问和处理方式，用单独字段记录每次修改的原因、时间和操作人；正式发布前清理临时批注，把结论沉淀进口径字典。"],[["批注太多太乱。"],"约定批注只用于过程沟通，处理完即删除；需要长期保留的信息改为备注列或独立变更日志，避免文件膨胀。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/annotate_xlsx.py","写入 20 行"]],[["scripts/annotate_xlsx.py","python",`from openpyxl import load_workbook
from openpyxl.comments import Comment

wb = load_workbook("out/report.xlsx")
ws = wb.active
ws["C2"].comment = Comment("口径待财务确认：是否含运费", "数据分析")
wb.save("out/report_marked.xlsx")
print("annotated")
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
`]]],
  ["da-metric-baseline","指标基线与目标管理",["指标基线","目标设定方法","滚动预测对齐","基线漂移"],["年初定的目标还合理吗","怎么用历史数据定基线","目标要不要中途调整"],["基线要可解释。","调整要留记录。"],"用历史同期、趋势外推和季节性分解建立基线，再叠加已知事件（新品、渠道扩张）得到目标；执行中按滚动预测更新预期，偏离基线超过阈值时触发评审，而不是拍脑袋改目标。",[[["基线要可解释。","调整要留记录。"],"用历史同期、趋势外推和季节性分解建立基线，再叠加已知事件（新品、渠道扩张）得到目标；执行中按滚动预测更新预期，偏离基线超过阈值时触发评审，而不是拍脑袋改目标。"],[["环境突变让基线失效。"],"设置基线复核机制：当结构发生不可逆变化（如关店、政策调整）时，公开说明并重设基线，保留旧口径的历史可比性。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/baseline.py","写入 24 行"]],[["scripts/baseline.py","python",`import pandas as pd

s = pd.Series([120, 125, 130, 138, 142, 150],
              index=pd.date_range("2025-01", periods=6, freq="MS"))
base = s.rolling(3).mean()
target = base.shift(1) * 1.06
print(pd.DataFrame({"实际": s, "基线": base.round(1), "目标": target.round(1)}))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
# 大数据量时改用 chunksize 分块读取
`]]],
  ["da-user-portrait","用户画像标签体系",["用户画像","标签体系","人群圈选","画像落地"],["想给用户打标签","怎么圈选目标人群","画像怎么应用到运营"],["标签要可计算。","先少后多。"],"标签分三类：属性标签（年龄、城市）、行为标签（近 30 天下单次数）、模型标签（流失概率、价格敏感度）。每个标签定义计算逻辑与更新频率，从 10 个以内的高价值标签起步，接入圈选平台后才算真正落地。",[[["标签要可计算。","先少后多。"],"标签分三类：属性标签（年龄、城市）、行为标签（近 30 天下单次数）、模型标签（流失概率、价格敏感度）。每个标签定义计算逻辑与更新频率，从 10 个以内的高价值标签起步，接入圈选平台后才算真正落地。"],[["标签很多但没人用。"],"跟踪标签的调用次数和业务效果，定期下线零调用标签；优先选择能直接驱动运营动作的标签，而不是技术上空转的统计量。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/portrait.py","写入 24 行"]],[["scripts/portrait.py","python",`import pandas as pd

df = pd.read_csv("data/users.csv")
df["价格敏感"] = df["coupon_rate"] > 0.6
df["活跃分层"] = pd.cut(df["login_30d"], [0, 2, 10, 30], labels=["沉默", "低频", "高频"])
sel = df[(df["价格敏感"]) & (df["活跃分层"] == "高频")]
print("目标人群:", len(sel))
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
# 异常数据先记录日志，不静默跳过
# 结果保留两位小数，避免浮点误差
# 大数据量时改用 chunksize 分块读取
`]]],
  ["da-geo-analysis","地理空间分析",["地理分析","门店辐射范围","区域热力","配送范围优化"],["新店开在哪","哪些区域订单密集","配送范围怎么划"],["坐标要统一。","密度不等于需求。"],"把地址解析为经纬度后做核密度估计或网格聚合，识别订单热点与空白区；门店选址需叠加人口、竞品分布和交通可达性，不能只看当前订单密度——现有门店本身会吸走需求。",[[["坐标要统一。","密度不等于需求。"],"把地址解析为经纬度后做核密度估计或网格聚合，识别订单热点与空白区；门店选址需叠加人口、竞品分布和交通可达性，不能只看当前订单密度——现有门店本身会吸走需求。"],[["边界区域样本太少。"],"用自适应带宽或合并相邻网格，避免小样本下的虚假峰值；同时在图中标注样本量，读者才能判断可信度。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","scripts/geo_density.py","写入 24 行"]],[["scripts/geo_density.py","python",`import pandas as pd
from sklearn.neighbors import KernelDensity
import numpy as np

df = pd.read_csv("data/orders.csv")
coords = df[["lng", "lat"]].dropna().values[:5000]
kde = KernelDensity(bandwidth=0.02).fit(coords)
grid = np.random.default_rng(0).uniform(coords.min(0), coords.max(0), (200, 2))
score = kde.score_samples(grid)
print("热点候选:", grid[score.argmax()])
# 参数说明：输入路径可按实际环境调整
# 输入路径可按实际环境调整
# 运行前确认依赖：pip install -r requirements.txt
# 输出统一写入 out 目录，便于报表引用
# 日期参数建议从命令行传入，方便调度
`]]],
  ["da-report-structure","分析报告写作结构",["分析报告结构","先讲结论","汇报逻辑","数据故事"],["分析报告怎么写","怎么把结论讲清楚","给管理层汇报要放什么"],["先结论后证据。","每页一个信息。"],"报告结构：一句话结论 → 关键指标现状 → 问题拆解与证据 → 建议行动及预期收益 → 风险与口径说明。每页只讲一个观点，图表配一句解读，数字保留到能支撑判断的精度。",[[["先结论后证据。","每页一个信息。"],"报告结构：一句话结论 → 关键指标现状 → 问题拆解与证据 → 建议行动及预期收益 → 风险与口径说明。每页只讲一个观点，图表配一句解读，数字保留到能支撑判断的精度。"],[["信息太多舍不得删。"],"把细节放附录，正文保留推理链；如果删掉某页结论不受影响，那页就该移走。写完后用「同事能不能复述结论」检验。"]],null,[["Read","data/raw.csv","读取原始数据，确认字段与行数"],["Write","docs/report_template.md","写入 22 行"]],[["docs/report_template.md","markdown",`# 月度经营分析（模板）

一、核心结论（3 条以内，含数字与归因）
二、关键指标看板（同比/环比/目标达成）
三、问题拆解（贡献度排序 + 证据）
四、行动建议（负责人、时间点、预期收益）
五、风险与口径附注
附录：明细数据与方法说明
> 备注：以上口径需与数据团队确认后固化。
> 版本：v1.0（示例）。
> 使用方式：替换其中的路径与表名即可运行。
> 输出：结果写入 out 目录，文件名按日期命名。
> 注意：运行前确认权限与依赖已就绪。
> 相关指标定义见 docs/metrics_dict.md。
> 数据来源以附件中的明细表为准。
`]]]
];
