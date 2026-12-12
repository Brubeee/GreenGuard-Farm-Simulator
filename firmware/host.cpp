// Board I/O only. Control code and vision included by build.py from unmodified sources.
#include <emscripten.h>
#include <string>
#include "GreenGuardRover/rover_wifi.h"
namespace ggwifi {void beginWifiAndHttp(WifiBridge&){}}
using String=std::string;
using portMUX_TYPE=int;
constexpr int portMUX_INITIALIZER_UNLOCKED=0,HIGH=1,LOW=0,OUTPUT=0,INPUT=0,SERIAL_8N1=0,PIXFORMAT_RGB565=1;
void portENTER_CRITICAL(int*){} void portEXIT_CRITICAL(int*){}
uint32_t simMs,echoL,echoR;
uint32_t millis(){return simMs;}
int pwm[40],dir[40],requested[2],branch,cmdLine,camLine,wireLine;
double zones[3];
void pinMode(int,int){} void ledcAttach(int,int,int){} void delay(int){} void delayMicroseconds(int){}
void digitalWrite(int p,int v){dir[p]=v;}
void ledcWrite(int p,int v){pwm[p]=v;}
uint32_t pulseIn(int p,int,uint32_t limit){auto e=p==33?echoL:echoR;return e>limit?0:e;}
std::string uart,gps,lastWire;
struct HardwareSerial{
 int id;
 HardwareSerial(int n):id(n){}
 void begin(int,int=0,int=0,int=0){}
 void printf(const char*,...){}
 void println(const char*){}
 void print(const char*s){lastWire=s;uart+=s;}
 std::string &src(){return id==1?uart:gps;}
 bool available(){return !src().empty();}
 int read(){int c=src()[0];src().erase(0,1);return c;}
} Serial(0),Serial1(1);
struct BLECharacteristic; struct BLEServer;
struct BLECharacteristicCallbacks{virtual void onWrite(BLECharacteristic*)=0;};
struct BLEServerCallbacks{virtual void onConnect(BLEServer*)=0;virtual void onDisconnect(BLEServer*)=0;};
struct BLE2902{};
struct BLECharacteristic{
 enum{PROPERTY_WRITE=1,PROPERTY_WRITE_NR=2,PROPERTY_READ=4,PROPERTY_NOTIFY=8};
 BLECharacteristicCallbacks* cb{};
 String v;
 String getValue(){return v;}
 void setValue(uint8_t*p,int n){v.assign((char*)p,n);}
 void notify(){}
 void addDescriptor(BLE2902*){}
 void setCallbacks(BLECharacteristicCallbacks* c){cb=c;}
} chars[2];
struct BLEService{void start(){} BLECharacteristic*createCharacteristic(const char*,int p){return &chars[p==3?0:1];}};
struct BLEServer{
 BLEServerCallbacks*cb;
 void setCallbacks(BLEServerCallbacks*c){cb=c;}
 BLEService* createService(const char*){static BLEService s;return &s;}
};
struct BLEAdvertising{void start(){} void addServiceUUID(const char*){}};
namespace BLEDevice{
 void init(const char*){} void setMTU(int){} void startAdvertising(){}
 BLEServer*createServer(){static BLEServer s;return &s;}
 BLEAdvertising*getAdvertising(){static BLEAdvertising a;return &a;}
}
uint8_t pixels[320*240*2];
struct camera_fb_t{int format=PIXFORMAT_RGB565,width=320,height=240;uint8_t*buf=pixels;} fb;
bool availableFrame;
camera_fb_t*esp_camera_fb_get(){return availableFrame?&fb:nullptr;}
void esp_camera_fb_return(camera_fb_t*){}
namespace path {
#include "path.inc"
}
#include "rover.inc"
#define API extern "C" EMSCRIPTEN_KEEPALIVE
API uint8_t* boot(){setup();path::cameraReady=true;bleServer->cb->onConnect(bleServer);return pixels;}
API void command(int n){
 if(n==3)bleServer->cb->onDisconnect(bleServer);
 else if(n==4)bleServer->cb->onConnect(bleServer);
 else{chars[0].v.assign(1,(char)n);chars[0].cb->onWrite(&chars[0]);}
}
API const char* wire(){return lastWire.c_str();}
API void nmea(double lat,double lon){
 char b[100];sprintf(b,"GPRMC,120000,A,%010.5f,N,%011.5f,E,0,0,121226",int(lat)*100+(lat-int(lat))*60,int(lon)*100+(lon-int(lon))*60);
 uint8_t crc=0;for(char*p=b;*p;p++)crc^=*p;
 char full[120];sprintf(full,"$%s*%02X\n",b,crc);gps+=full;
}
API double* tick(int t,int l,int r,int frame,int noSonar){
 simMs=t;echoL=l;echoR=r;availableFrame=frame;path::loop();
 if(noSonar)lastSonarAtMs=t; // simulate a stalled sampling task
 loop();
 static double out[32];
 double v[]={double(stateCode()),double(guidance.sequence),double(guidance.steering),double(guidance.confidence),double(guidance.greenPermille),
 double(pwm[25]*(dir[26]?1:-1)),double(pwm[27]*(dir[14]?1:-1)),rangeLeft.cm,rangeRight.cm,double(t-rangeLeft.atMs),double(t-rangeRight.atMs),double(t-guidanceAtMs),
 gapEstimateMeters,double(completedPasses),double(branch),zones[0],zones[1],zones[2],double(inputsFreshNow(t)&&phoneConnected),double(phoneConnected),double(requested[0]),double(requested[1]),gpsLatitude,gpsLongitude,double(cmdLine),double(camLine),double(wireLine),double(turnaroundPausePending)};
 memcpy(out,v,sizeof(v));return out;
}
API int reference(){
 auto s=path::referenceFrame(&fb);
 return s.steering==guidance.steering && s.greenPermille==guidance.greenPermille && s.confidence==guidance.confidence;
}

