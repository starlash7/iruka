---
name: verify
description: Iruka의 변경이 정말 끝났는지 확인한다. 화면이나 기능을 바꾼 뒤, PR을 올리기 전, "확인해줘"나 "화면 깨진 데 없는지 봐줘"라는 요청에 쓴다.
---

기준은 [AGENTS.md](../../../AGENTS.md)의 완료 기준이고, 각 검사가 무엇을 잡고 못 잡는지는 [eval/README.md](../../../eval/README.md)에 있다. 여기에는 순서만 적는다.

1. 서로 기다리지 않는 검사를 한 번에 돌린다(약 2분).

   ```
   mkdir -p .context
   npm run format:check
   npm run eval > .context/eval.log 2>&1 & a=$!
   npm run build > .context/build.log 2>&1 & b=$!
   npm run eval:screens > .context/screens.log 2>&1 & c=$!
   for i in 1 2 3; do node --experimental-strip-types --test --test-shard=$i/3 --test-concurrency=1 tests/*.test.mjs > .context/test-$i.log 2>&1 & eval "t$i=$!"; done
   for p in $a $b $c $t1 $t2 $t3; do wait $p; echo $?; done
   ```

   0이 아닌 것이 있으면 그 로그를 읽고 고친 뒤 다시 돌린다.
2. 화면을 바꿨으면 `.context/screens/<화면>-<360|390|1280|1920>-<ko|en>.png`에서 바꾼 화면을 직접 본다. 한 화면만 다시 찍으려면 `npm run eval:screens -- chat`.
3. 검사가 못 잡은 결함을 눈으로 찾았으면, 고치기 전에 `eval/screens/check.mjs`나 `eval/cases/`에 넣어 실패하는지 본다.
4. 프롬프트나 모델을 바꿨으면 `npm run eval:live`로 무료 연습까지만 한다. `-- --live`는 돈이 들어 사용자가 요청했을 때만 쓴다.
5. 실제 로그인, 실제 모델, 실제 휴대폰처럼 확인하지 못한 것을 보고에 적는다.
