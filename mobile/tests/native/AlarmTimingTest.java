import expo.modules.proofhabitalarm.AlarmTiming;
import java.time.ZonedDateTime;

public class AlarmTimingTest {
  static long at(String time){return ZonedDateTime.parse(time).toInstant().toEpochMilli();}
  static void equal(long actual,long expected){if(actual!=expected)throw new AssertionError(actual+" != "+expected);}
  public static void main(String[] args){
    long now=at("2026-10-05T09:00:00+08:00[Asia/Singapore]");
    equal(AlarmTiming.next(now+5000,0,now,-1,-1,"Asia/Singapore"),now+5000);
    equal(AlarmTiming.next(now,0,now,-1,-1,"UTC"),0);
    equal(AlarmTiming.next(now-60000,60000,now,-1,-1,"UTC"),now+60000);
    equal(AlarmTiming.next(now+30*60000,30*60000,now,-1,-1,"UTC"),now+30*60000);
    equal(AlarmTiming.next(now,60000,now+10000*60000L,-1,-1,"UTC"),now+10001*60000L);
    equal(AlarmTiming.quiet(now,8*60,10*60,"Asia/Singapore"),now+60*60000);
    equal(AlarmTiming.quiet(at("2026-10-05T23:00:00+08:00[Asia/Singapore]"),22*60,7*60,"Asia/Singapore"),at("2026-10-06T07:00:00+08:00[Asia/Singapore]"));
    equal(AlarmTiming.quiet(now,-1,-1,"UTC"),now);
    equal(AlarmTiming.quiet(now,9*60,9*60,"Asia/Singapore"),now);
    boolean rejected=false;try{AlarmTiming.next(now,1,now,-1,-1,"UTC");}catch(IllegalArgumentException expected){rejected=true;}
    if(!rejected)throw new AssertionError("Invalid short interval accepted");
    System.out.println("Alarm timing checks passed: test, one-shot expiry, uncapped repeats, edited interval, quiet hours and validation.");
  }
}
