cmake_minimum_required(VERSION 3.22.1)
project("voiceengine")

add_library(
    voiceengine
    SHARED
    voice_engine.cpp
)

find_library(log-lib log)

target_compile_features(voiceengine PRIVATE cxx_std_17)
target_link_libraries(voiceengine ${log-lib} m)
