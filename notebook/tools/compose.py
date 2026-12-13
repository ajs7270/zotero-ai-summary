"""Join the two skill outputs to a single PDF-bound, replaceable Zotero reading."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

import fitz
from paper import render_guides

HERE = Path(__file__).resolve().parent
SOURCES = {"summary": "Summary", "pinpoint-lesson": "Pin Point Lesson"}
OPEN = re.compile(r"<!--\s*pn:([1-9]\d*-(?:[1-9]\d*|review|after))\s*-->")
CLOSE = re.compile(r"<!--\s*/pn\s*-->")


def digest(data):
    return sha256(data).hexdigest()


def encode(data):
    return json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()


def read_units(text, title, edition):
    """Preserve normal section prose in the skill files, project only linked passages."""
    if not text or not re.match(r"^# " + re.escape(title) + r" \([^\n)]+\)\s*$", text.splitlines()[0]):
        raise ValueError(f"{title} 문서의 첫 줄을 확인하세요.")
    if re.findall(r"(?m)^<!--\s*paper-sha256:\s*([a-f0-9]{64})\s*-->\s*$",text) != [edition]:
        raise ValueError(f"{title}의 PDF 판본이 다릅니다.")
    units, group, lines = {}, None, []
    for n, line in enumerate(text.splitlines(),1):
        match = OPEN.fullmatch(line.strip())
        if match:
            key = match[1]
            if group or key in units:
                raise ValueError(f"{title} {n}행 · 중첩되거나 중복된 위치 {key}")
            group, lines = key, []
        elif CLOSE.fullmatch(line.strip()):
            entry = "\n".join(lines).strip()
            if not group or not entry:
                raise ValueError(f"{title} {n}행 · 열리지 않았거나 빈 구절입니다.")
            units[group] = entry
            group = None
        elif re.search(r"<!--\s*/?pn\b",line):
            raise ValueError(f"{title} {n}행 · 연결 표기를 확인하세요.")
        elif group:
            lines.append(line.strip())
    if group or not units:
        raise ValueError(f"{title}에 연결된 구절이 없거나 닫는 표기가 없습니다.")
    return units


def get(units,key):
    if key not in units:
        raise ValueError(f"{key}에 필요한 핵심 또는 심화 구절이 없습니다.")
    return units.pop(key)


def lesson_blocks(text,figures):
    for part in re.split(r"\n{2,}",text):
        part=part.strip()
        if not part:
            continue
        fig=re.fullmatch(r"<!--\s*figure:([a-zA-Z0-9_-]+)\s*-->",part)
        detail=re.fullmatch(r"<!--\s*detail:(.+?)\s*-->\s*(.+)",part,re.S)
        if fig:
            value=get(figures,fig[1])
            kind=value.get("type")
            if kind=="widget":
                if set(value)!={"type","key"}:
                    raise ValueError("맞춤 그림은 등록된 키만 지정할 수 있습니다.")
                value={"key":value["key"]}
            elif kind not in ("steps","equation","comparison"):
                raise ValueError("지원하지 않는 그림입니다.")
            yield kind,value
        elif detail:
            yield "detail",{"title":detail[1].strip(),"text":detail[2]}
        elif part.startswith("<!-- caption -->"):
            yield "caption",{"text":part[len("<!-- caption -->"):].strip()}
        elif "<!--" in part:
            raise ValueError("그림과 해설 사이에 빈 줄을 넣고 구문을 확인하세요.")
        elif part.startswith("> "):
            yield "jot",{"text":part[2:].strip()}
        else:
            yield "paragraph",{"text":part}


def compose(folder, pdf_path=None):
    folder=Path(folder)
    pdf_path=Path(pdf_path or folder/"paper.pdf")
    edition=digest(pdf_path.read_bytes())
    raw=(folder/"anchors.json").read_bytes()
    spec=json.loads(raw)
    if "edition" in spec and spec["edition"]!=edition:
        raise ValueError("근거 파일의 PDF 판본이 다릅니다.")
    figures=dict(spec.get("figures",{}))
    sources={"anchors":digest(raw)}
    passages={}
    for key,title in SOURCES.items():
        raw=(folder/(key+".md")).read_bytes()
        sources[key]=digest(raw)
        passages[key]=read_units(raw.decode("utf-8-sig").strip(),title,edition)
    summary,lesson=passages.values()
    seed={"title":spec["title"],"label":spec.get("label",spec["title"]),
          "credit":spec.get("credit",""),"url":spec.get("url",""),"edition":edition,"pages":[]}
    overlays=[]
    with fitz.open(pdf_path) as pdf:
        if not pdf.is_pdf or pdf.needs_pass or len(pdf)!=len(spec["pages"]):
            raise ValueError("열 수 있는 PDF와 같은 쪽수의 근거 파일이 필요합니다.")
        for i,(page,ref) in enumerate(zip(pdf,spec["pages"]),1):
            if page.rotation:
                raise ValueError(f"{i}쪽은 회전된 PDF입니다. 회전하지 않은 판본이 필요합니다.")
            overlay,areas,quotes=render_guides(page,i,ref)
            overlays.append(overlay)
            name=ref.get("name",str(i)+"쪽")
            folio=str(ref.get("folio") or i)
            blocks=[]
            geometry={"width":page.rect.width,"height":page.rect.height,"rotation":page.rotation}
            seed["pages"].append(dict(name=name,folio=folio,section=ref.get("section") or name,
                                      terms=ref.get("terms",[]),blocks=blocks,**geometry))
            page_ev=dict(pageIndex=i-1,folio=folio,space="pdf-top-left",quote="",rects=[],**geometry)

            def add(kind,value,group="",evidence=page_ev):
                blocks.append(dict(id=f"p{i}-{len(blocks)+1}",type=kind,group=group,
                                   evidence=evidence,value=value))

            add("heading",{"text":ref.get("heading") or name})
            for j,note in enumerate(ref["notes"],1):
                group=f"{i}-{j}"
                if not areas[j-1]:
                    raise ValueError(f"{group}에 원문 근거가 없습니다.")
                ev={**page_ev,"rects":areas[j-1],"quote":quotes[j-1]}
                brief=get(summary,group)
                if "\n\n" in brief or "<!--" in brief:
                    raise ValueError(f"{group} 핵심은 한 문단으로 작성하세요.")
                add("title",{"text":note["title"]},group,ev)
                add("brief",{"text":brief},group,ev)
                for kind,value in lesson_blocks(get(lesson,group),figures):
                    add(kind,value,group,ev)
            for kind,value in lesson_blocks(lesson.pop(f"{i}-after",""),figures):
                add(kind,value)
            if f"{i}-review" in lesson:
                qa=re.fullmatch(r"Q(\d+)\.\s*(.+?)\n+A\1\.\s*(.+)",lesson.pop(f"{i}-review"),re.S)
                if not qa:
                    raise ValueError(f"{i}쪽 복습의 질문과 답을 확인하세요.")
                add("review",{"title":qa[2].strip(),"text":qa[3].strip()})
    for what,unused in [("핵심",summary),("심화",lesson),("그림",figures)]:
        if unused:
            raise ValueError(f"연결하지 않은 {what} 항목 · {list(unused)}")
    data=dict(format="paper-notebook",seed=seed,sources=sources,overlays=overlays)
    result=subprocess.run(["node",str(HERE/"check.mjs"),edition],input=encode(data),capture_output=True)
    if result.returncode:
        raise ValueError(result.stderr.decode().strip())
    return data


def publish(data,out):
    """Publish by PDF identity only. Readers see a complete old or new file."""
    out=Path(out)
    out.mkdir(parents=True,exist_ok=True)
    target=out/(data["seed"]["edition"]+".json")
    content=encode(data)
    if target.is_file() and target.read_bytes()==content:
        return target,"동일"
    fd,name=tempfile.mkstemp(dir=out,prefix=".generating-")
    try:
        with os.fdopen(fd,"wb") as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(name,target)
    finally:
        Path(name).unlink(missing_ok=True)
    return target,"생성"


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("operation",choices=["check","build","publish"])
    cli.add_argument("sources",type=Path)
    cli.add_argument("--pdf",type=Path)
    cli.add_argument("--out",type=Path)
    cli.add_argument("--lab",type=Path)
    args=cli.parse_args()
    data=compose(args.sources,args.pdf)
    print(f'{data["seed"]["label"]} · {len(data["overlays"])}쪽 · 원문 연결 {sum(len(p["pins"]) for p in data["overlays"])}개')
    if args.operation=="check":
        return
    if args.operation=="publish":
        if not args.lab or args.out:
            cli.error("명시적인 --lab 경로가 필요합니다.")
        lab=args.lab.resolve()
        if (lab/".paper-notebook-lab").read_text().splitlines() not in [[str(lab),"preview"],[str(lab),"checks"]] or (lab/"notebooks").is_symlink():
            cli.error("준비한 Zotero 테스트 프로필이 아닙니다.")
        destination=lab/"notebooks"
    else:
        if not args.out or args.lab:
            cli.error("명시적인 --out 경로가 필요합니다.")
        destination=args.out
    path,state=publish(data,destination)
    print(f"{state} · {path}")


if __name__=="__main__":
    try:
        main()
    except (ValueError,KeyError,IndexError,OSError,RuntimeError,AttributeError,TypeError) as exc:
        sys.exit(f"생성 중단 · {exc}")
